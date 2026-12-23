from __future__ import annotations

import re
from dataclasses import dataclass, replace
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

import httpx

from .config import get_settings
from .escalation import EscalationPolicy, EscalationReason
from .http_tools import DataGovMandiTool, OpenMeteoWeatherTool
from .provider_adapters import GeminiToolRouter, OllamaToolRouter
from .intent import DISTRICTS, classify_intent, extract_farming_entities, hindi_name, is_english
from .provenance import SourceRecord, ToolResult
from .schemas import Intent, LocationContext
from .tools import DemoMandiTool, DemoWeatherTool, PMKisanSchemeTool
from .scheme_catalog import get_scheme
from .scheme_freshness import assess_scheme_freshness


@dataclass(frozen=True)
class AgentContext:
    household_id: str | None
    language: str = "hi"
    location: LocationContext | None = None


@dataclass(frozen=True)
class AgentOutcome:
    intent: Intent
    reply: str
    result: ToolResult | None
    confidence: float
    escalated: bool
    escalation_reason: EscalationReason | None
    tool_name: str | None = None
    results: tuple[ToolResult, ...] = ()


def _is_demo(result: ToolResult) -> bool:
    return result.source is not None and result.source.freshness_status == "demo"


def _demo_note(result: ToolResult, english: bool = False) -> str:
    if not _is_demo(result):
        return ""
    return "This is only an example, not the real weather. " if english else "यह सिर्फ़ नमूना है, असली मौसम नहीं: "


def _mandi_reply(d: dict, market: str, date: str, wants_today: bool, demo: bool, english: bool = False) -> str:
    old = wants_today and date != datetime.now(ZoneInfo("Asia/Kolkata")).date().isoformat()
    if english:
        price = f"{d['commodity']} in {market}: modal price ₹{d['modal_price']} per quintal"
        if demo:
            return f"This is only an example, not a real price. {price}. Ask the mandi for the real price."
        if old:
            return f"The government source has no record for today. The latest one is {price} (data dated {date})."
        return f"From government market data, {price} (data dated {date})."
    place, crop = hindi_name(market), hindi_name(d["commodity"])
    if demo:
        return f"यह सिर्फ़ नमूना है, असली भाव नहीं: {place} में {crop} का मॉडल भाव ₹{d['modal_price']} प्रति क्विंटल। असली भाव के लिए मंडी से पूछें।"
    if old:
        return f"सरकारी स्रोत में आज का रिकॉर्ड उपलब्ध नहीं मिला। सबसे हाल का सत्यापित {place} भाव {crop} के लिए ₹{d['modal_price']} प्रति क्विंटल है (डेटा दिनांक {date})।"
    return f"सरकारी बाजार डेटा के अनुसार {place} में {crop} का मॉडल भाव ₹{d['modal_price']} प्रति क्विंटल है (डेटा दिनांक {date})।"


def _weather_reply(data: dict[str, object], message: str, location: LocationContext | None = None, english: bool = False) -> str:
    place = ""
    if location is not None and location.label:
        place = next((name for name, value in DISTRICTS.items() if value[0] == location.label), location.label) if english else location.label
        place += ": "
    return place + _weather_text(data, message, english)


def _weather_text(data: dict[str, object], message: str, english: bool = False) -> str:
    lowered = message.casefold()
    if (any(term in lowered for term in ("कल", "tomorrow")) or re.search(r"\bkal\b", lowered)) and data.get("tomorrow_rain_probability_pct") is not None:
        probability = data["tomorrow_rain_probability_pct"]
        rainfall = data.get("tomorrow_precipitation_mm")
        if english:
            extra = f", about {rainfall} mm" if rainfall is not None else ""
            return f"the forecast for {data.get('tomorrow_date') or 'tomorrow'} gives up to a {probability}% chance of rain{extra}."
        extra = f" और अनुमानित वर्षा {rainfall} mm" if rainfall is not None else ""
        return f"उपलब्ध मौसम अनुमान के अनुसार {data.get('tomorrow_date') or 'कल'} को बारिश की अधिकतम संभावना {probability}% है{extra}।"
    probability = data.get("rain_probability_pct", data.get("next_24h_rain_probability_max", 0))
    if english:
        return f"it is {data.get('temperature_c', 'an unknown temperature')}°C now, with up to a {probability}% chance of rain in the next 24 hours."
    temperature = data.get("temperature_c", "उपलब्ध नहीं")
    return f"उपलब्ध मौसम जानकारी के अनुसार तापमान {temperature}°C है और अगले 24 घंटे में बारिश की अधिकतम संभावना {probability}% है।"


def _catalogue_scheme_response(scheme, english: bool = False) -> tuple[str, ToolResult]:
    freshness = assess_scheme_freshness(scheme.source_checked_on)
    eligibility = " ".join(scheme.eligibility_notes)
    documents = ", ".join(scheme.required_documents)
    reply = (
        f"{scheme.name}: {scheme.summary} "
        f"पात्रता: {eligibility} "
        f"संभावित दस्तावेज़: {documents}. "
        f"कैटलॉग समीक्षा तिथि {scheme.source_checked_on} है ({freshness.status}); यह लाइव सरकारी जाँच नहीं है। "
        f"अंतिम पात्रता, राज्य/सीजन की शर्तें और समय-सीमा आधिकारिक पोर्टल पर जाँचें: "
        f"{scheme.application_url}"
    )
    if english:
        reply = (
            f"{scheme.name}: {scheme.summary} Eligibility: {eligibility} Documents that may be asked for: {documents}. "
            f"This was last reviewed on {scheme.source_checked_on} ({freshness.status}) and is not a live government check. "
            f"Confirm eligibility, conditions and deadlines on the official portal: {scheme.application_url}"
        )
    result = ToolResult(
        ok=True,
        data={
            "scheme_id": scheme.scheme_id,
            "name": scheme.name,
            "eligibility_notes": list(scheme.eligibility_notes),
            "required_documents": list(scheme.required_documents),
            "application_url": scheme.application_url,
            "source_checked_on": scheme.source_checked_on,
            "freshness_status": freshness.status,
            "catalogue_review_age_days": freshness.age_days,
            "source_retrieved_live": False,
        },
        source=SourceRecord(
            name=scheme.name,
            url=scheme.source_url,
            retrieved_at=None,
            freshness_note=f"Catalogue review {scheme.source_checked_on} · {freshness.status}; this was not a live government lookup. Verify current official rules.",
            freshness_status=freshness.status,
        ),
    )
    return reply, result


class ToolPolicy:
    """Server-side capability gate: intent may suggest, policy decides what can run."""

    ALLOWED: dict[Intent, frozenset[str]] = {
        "farming": frozenset({"get_mandi_price", "get_weather"}),
        "scheme": frozenset({"get_pmkisan_info"}),
        "human": frozenset({"request_human"}),
        "document": frozenset(),
        "task": frozenset(),
        "general": frozenset(),
    }

    @classmethod
    def permits(cls, intent: Intent, tool_name: str) -> bool:
        return tool_name in cls.ALLOWED.get(intent, frozenset())


class Orchestrator:
    def __init__(self) -> None:
        settings = get_settings()
        if settings.demo_mode:
            self.weather = DemoWeatherTool()
            self.mandi = DemoMandiTool()
        else:
            self.weather = OpenMeteoWeatherTool()
            self.mandi = (
                DataGovMandiTool(
                    api_key=settings.mandi_api_key,
                    resource_id=settings.mandi_resource_id,
                    api_base=settings.mandi_api_base,
                )
                if settings.mandi_api_key and settings.mandi_resource_id
                else None
            )
        self.escalation = EscalationPolicy()
        self.scheme = PMKisanSchemeTool()
        if settings.demo_mode:
            # Keep demo-mode CI and synthetic-data runs deterministic and network-free.
            self.reasoning_router = None
        elif getattr(settings, "llm_provider", "gemini").casefold() == "ollama":
            self.reasoning_router = OllamaToolRouter(
                base_url=getattr(settings, "ollama_base_url", "http://127.0.0.1:11434"),
                model=getattr(settings, "llm_model", "qwen2.5:7b"),
                timeout_seconds=getattr(settings, "ollama_timeout_seconds", 20.0),
            )
        elif getattr(settings, "llm_provider", "gemini").casefold() == "gemini" and settings.gemini_api_key:
            self.reasoning_router = GeminiToolRouter(settings.gemini_api_key, settings.llm_model)
        else:
            # Unknown or unconfigured providers disable optional reasoning; deterministic
            # intent and tool policy remain the source of truth.
            self.reasoning_router = None

    def _tool_name(self, intent: Intent, tool_name: str) -> str:
        if not ToolPolicy.permits(intent, tool_name):
            raise RuntimeError(f"tool_not_permitted:{intent}:{tool_name}")
        return tool_name

    def _outcome(
        self,
        *,
        intent: Intent,
        reply: str,
        result: ToolResult | None = None,
        confidence: float = 0.9,
        explicit_human_request: bool = False,
        safety_boundary: bool = False,
        tool_name: str | None = None,
        results: tuple[ToolResult, ...] = (),
    ) -> AgentOutcome:
        decision = self.escalation.evaluate(
            confidence=confidence,
            explicit_human_request=explicit_human_request,
            provider_failed=bool(result and not result.ok) or any(not item.ok for item in results),
            safety_boundary=safety_boundary,
        )
        return AgentOutcome(
            intent=intent,
            reply=reply,
            result=result,
            confidence=decision.confidence,
            escalated=decision.escalate,
            escalation_reason=decision.reason,
            tool_name=tool_name,
            results=results or ((result,) if result else ()),
        )

    async def handle(self, message: str, context: AgentContext) -> AgentOutcome:
        named = extract_farming_entities(message).district
        if named is not None:
            # A district the person names beats wherever the phone happens to be.
            label, latitude, longitude, _ = DISTRICTS[named]
            context = replace(context, location=LocationContext(latitude=latitude, longitude=longitude, label=label))
        intent = classify_intent(message)
        english = is_english(message)

        # Optional reasoning-provider assist. The provider may select only a declared
        # capability; deterministic adapters still own factual execution and validation.
        if self.reasoning_router is not None:
            try:
                selected = await self.reasoning_router.choose(message)
                if selected and selected.name == "request_human" and intent == "human":
                    return self._outcome(
                        intent="human",
                        reply=("No helper team is connected to Saathi yet, so please go to the nearest CSC or SARAL Kendra. Saathi can make a summary of your problem to show there." if english else "ठीक है। अभी साथी से कोई सहायक टीम जुड़ी नहीं है, इसलिए नज़दीकी CSC या सरल केंद्र पर जाएँ। साथी आपकी बात का एक सारांश बना सकता है जो आप वहाँ दिखा सकें।"),
                        confidence=0.95,
                        explicit_human_request=True,
                        tool_name=self._tool_name("human", "request_human"),
                    )
                if selected and selected.name == "get_weather" and intent == "farming" and context.location is not None:
                    # Model arguments must never override the user's trusted location context.
                    # The model selects a capability; the server supplies factual coordinates.
                    latitude = float(context.location.latitude)
                    longitude = float(context.location.longitude)
                    if not -90 <= latitude <= 90 or not -180 <= longitude <= 180:
                        raise ValueError("context_location_invalid")
                    result = await self.weather.forecast(latitude=latitude, longitude=longitude)
                    if result.ok:
                        data = result.data
                        return self._outcome(
                            intent="farming",
                            reply=_demo_note(result, english) + _weather_reply(data, message, context.location, english),
                            result=result,
                            confidence=0.9,
                            tool_name="get_weather",
                        )
                if selected and selected.name == "get_mandi_price" and intent == "farming" and self.mandi is not None:
                    # The model may select a data tool, but user entities come only
                    # from deterministic extraction—not model-generated geography/crops.
                    entities = extract_farming_entities(message)
                    commodity = entities.commodity
                    state = entities.state
                    district = entities.district or entities.market
                    if commodity and state and district:
                        result = await self.mandi.price(commodity=commodity, state=state, district=district)
                        if result.ok:
                            data = result.data
                            market = data.get("market") or district or state
                            date = data.get("arrival_date") or "latest returned date"
                            return self._outcome(
                                intent="farming",
                                reply=_mandi_reply(data, market, date, any(x in message.casefold() for x in ("आज", "today", "aaj")), _is_demo(result), english),
                                result=result,
                                confidence=0.9,
                                tool_name="get_mandi_price",
                            )
            except (ValueError, TypeError, RuntimeError, httpx.HTTPError):
                pass

        if intent == "human":
            return self._outcome(
                intent=intent,
                reply=("No helper team is connected to Saathi yet, so please go to the nearest CSC or SARAL Kendra. Saathi can make a summary of your problem to show there." if english else "ठीक है। अभी साथी से कोई सहायक टीम जुड़ी नहीं है, इसलिए नज़दीकी CSC या सरल केंद्र पर जाएँ। साथी आपकी बात का एक सारांश बना सकता है जो आप वहाँ दिखा सकें।"),
                confidence=1.0,
                explicit_human_request=True,
                tool_name=self._tool_name(intent, "request_human"),
            )

        if intent == "farming":
            lowered = message.casefold()

            def contains_term(term: str) -> bool:
                return re.search(
                    rf"(?<![\w\u0900-\u097F]){re.escape(term)}(?![\w\u0900-\u097F])",
                    lowered,
                    flags=re.UNICODE,
                ) is not None

            # Use term boundaries here. Plain substring matching makes words such
            # as "संभावना" accidentally match the mandi signal "भाव".
            wants_weather = any(contains_term(x) for x in ("मौसम", "बारिश", "weather", "rain", "mausam", "barish", "baarish", "बरसात", "मींह"))
            wants_mandi = any(contains_term(x) for x in ("मंडी", "mandi", "भाव", "रेट", "price", "bhav", "rate"))
            wants_tomorrow = any(x in lowered for x in ("कल", "tomorrow", "tomorrow's"))
            wants_today = any(x in lowered for x in ("आज", "today", "aaj"))
            if wants_weather and wants_mandi:
                location = context.location
                if location is None:
                    return self._outcome(
                        intent=intent,
                        reply=("I can look up the mandi price, but for the weather I need your place. Please tell me your district." if english else "मंडी का भाव तो देखा जा सकता है, लेकिन मौसम के लिए आपका शहर या स्थान चाहिए। कृपया अपना जिला या स्थान बताइए।"),
                        confidence=0.72,
                        tool_name=self._tool_name(intent, "get_weather"),
                    )
                entities = extract_farming_entities(message)
                missing = []
                if not entities.commodity:
                    missing.append("crop" if english else "फसल")
                if not entities.state:
                    missing.append("state" if english else "राज्य")
                if not entities.district and not entities.market:
                    missing.append("district or mandi" if english else "जिला या मंडी")
                if missing:
                    return self._outcome(
                        intent=intent,
                        reply="For both the mandi price and the weather, please also tell me the " + " and ".join(missing) + "." if english else "मंडी और मौसम दोनों सही बताने के लिए " + " और ".join(missing) + " बताइए।",
                        confidence=0.78,
                        tool_name=self._tool_name(intent, "get_mandi_price"),
                    )
                weather_result = await self.weather.forecast(latitude=location.latitude, longitude=location.longitude)
                mandi_result = (
                    await self.mandi.price(
                        commodity=entities.commodity,
                        state=entities.state,
                        district=entities.district,
                        market=entities.market,
                    )
                    if self.mandi is not None
                    else ToolResult(
                        ok=False,
                        error_code="MANDI_PROVIDER_NOT_CONFIGURED",
                        retryable=False,
                        data={},
                    )
                )
                parts = []
                if mandi_result.ok:
                    d = mandi_result.data
                    market = d.get("market") or entities.market or entities.district or entities.state
                    date = d.get("arrival_date") or "latest returned date"
                    parts.append(_mandi_reply(d, market, date, wants_today, _is_demo(mandi_result), english))
                else:
                    parts.append(("The government mandi source gave no reliable price for this, so I will not guess one." if english else "सरकारी मंडी स्रोत से इस अनुरोध के लिए विश्वसनीय भाव नहीं मिला, इसलिए मैं भाव का अनुमान नहीं दूँगा।"))
                if weather_result.ok:
                    d = weather_result.data
                    parts.append(_demo_note(weather_result, english) + _weather_reply(d, message, context.location, english))
                else:
                    parts.append(("Weather information is not available right now, so I will not guess the chance of rain." if english else "मौसम की जानकारी अभी उपलब्ध नहीं है, इसलिए मैं बारिश की संभावना का अनुमान नहीं दूँगा।"))
                return self._outcome(
                    intent=intent,
                    reply=" ".join(parts),
                    result=mandi_result if mandi_result.ok else weather_result,
                    results=(mandi_result, weather_result),
                    confidence=0.9 if mandi_result.ok and weather_result.ok else 0.6,
                    tool_name="get_mandi_price+get_weather",
                )

            if wants_weather:
                location = context.location
                if location is None:
                    return self._outcome(
                        intent=intent,
                        reply=("To tell you the weather I need your place. Please tell me your district." if english else "मौसम बताने के लिए आपका शहर या स्थान चाहिए। कृपया अपना जिला या स्थान बताइए।"),
                        confidence=0.72,
                        tool_name="get_weather",
                    )
                result = await self.weather.forecast(latitude=location.latitude, longitude=location.longitude)
                if result.ok:
                    d = result.data
                    return self._outcome(
                        intent=intent,
                        reply=_demo_note(result, english) + _weather_reply(d, message, context.location, english),
                        result=result,
                        tool_name="get_weather",
                    )
                return self._outcome(
                    intent=intent,
                    reply=("Weather information is not available right now, and I will not guess." if english else "अभी मौसम की जानकारी उपलब्ध नहीं है। मैं गलत जानकारी नहीं देना चाहता।"),
                    result=result,
                    confidence=0.55,
                    tool_name="get_weather",
                )

            if not wants_mandi and not extract_farming_entities(message).commodity:
                return self._outcome(
                    intent=intent,
                    reply=("For farming, Saathi can only tell mandi prices and weather. Name the crop and district, for example: What is the mustard price in Hisar?" if english else "खेती में साथी अभी सिर्फ़ मंडी का भाव और मौसम बता सकता है। फसल और जिला बताकर पूछिए, जैसे: हिसार में सरसों का भाव क्या है?"),
                    confidence=0.72,
                )

            if self.mandi is None:
                return self._outcome(
                    intent=intent,
                    reply=("The government price source is not connected to Saathi yet, so it will not give a price." if english else "मंडी के सरकारी भाव का स्रोत अभी साथी से जुड़ा नहीं है, इसलिए वह भाव नहीं बताएगा।"),
                    confidence=0.55,
                    tool_name="get_mandi_price",
                )

            entities = extract_farming_entities(message)
            missing = []
            if not entities.commodity:
                missing.append("crop" if english else "फसल")
            if not entities.state:
                missing.append("state" if english else "राज्य")
            if not entities.district and not entities.market:
                missing.append("district or mandi" if english else "जिला या मंडी")

            if missing:
                return self._outcome(
                    intent=intent,
                    reply="For the right government price, please also tell me the " + " and ".join(missing) + "." if english else "मंडी का सही सरकारी भाव बताने के लिए " + " और ".join(missing) + " बताइए।",
                    confidence=0.78,
                    tool_name="get_mandi_price",
                )

            result = await self.mandi.price(
                commodity=entities.commodity,
                state=entities.state,
                district=entities.district,
                market=entities.market,
            )
            if result.ok:
                d = result.data
                market = d.get("market") or entities.market or entities.district or entities.state
                date = d.get("arrival_date") or "latest returned date"
                reply = _mandi_reply(d, market, date, wants_today, _is_demo(result), english)
                return self._outcome(
                    intent=intent,
                    reply=reply,
                    result=result,
                    tool_name="get_mandi_price",
                )
            return self._outcome(
                intent=intent,
                reply=("The government mandi source gave no reliable price right now. I will not guess." if english else "अभी सरकारी मंडी स्रोत से विश्वसनीय भाव नहीं मिला। मैं अनुमान नहीं दूँगा।"),
                result=result,
                confidence=0.55,
                tool_name="get_mandi_price",
            )

        if intent == "scheme":
            lowered = message.casefold()
            scheme_id = None
            if any(term in lowered for term in ("pmfby", "fasal bima", "crop insurance", "फसल बीमा")):
                scheme_id = "pmfby"
            elif any(term in lowered for term in ("pm-kisan", "pm kisan", "किसान", "किसान योजना")):
                scheme_id = "pm-kisan"
            scheme = get_scheme(scheme_id) if scheme_id else None
            if scheme is not None:
                reply, result = _catalogue_scheme_response(scheme, english)
                return self._outcome(
                    intent="scheme",
                    reply=reply,
                    result=result,
                    confidence=0.95,
                    tool_name="get_pmkisan_info" if scheme_id == "pm-kisan" else "get_scheme_catalog",
                )

        if intent == "scheme" and any(x in message.casefold() for x in ("किसान", "pm-kisan", "pm kisan", "किसान योजना")):
            result = await self.scheme.explain()
            return self._outcome(
                intent=intent,
                reply="आधिकारिक PM-KISAN जानकारी के अनुसार पात्र landholding farmer families के लिए सालाना ₹6,000 तीन बराबर किस्तों में दिए जाते हैं और registered farmers के लिए eKYC mandatory है। अंतिम eligibility सरकार की scheme guidelines और verification पर निर्भर है।",
                result=result,
                confidence=0.96,
                tool_name=self._tool_name(intent, "get_pmkisan_info"),
            )

        replies = {
            "scheme": ("On this page Saathi has official information on PM-KISAN and crop insurance. For another scheme, see myscheme.gov.in or ask at the nearest CSC." if english else "इस पेज पर साथी के पास पीएम-किसान और फसल बीमा की सरकारी जानकारी है। दूसरी योजना के लिए myscheme.gov.in देखें या नज़दीकी CSC पर पूछें।"),
            "document": ("Tell me what the paper is for, such as a pension, Family ID or income certificate. Then Saathi can say which paper is needed." if english else "बताइए कागज किस काम का है, जैसे पेंशन, फैमिली आईडी या आय प्रमाण पत्र। तब साथी बता पाएगा कि कौन सा कागज चाहिए।"),
            "task": ("This page is for questions and does not save reminders. For work stuck with an office, use the Get work done page." if english else "यह पेज सवालों के लिए है, यहाँ याद दिलाने वाला काम दर्ज नहीं होता। किसी दफ़्तर में अटका काम Get work done पेज पर दर्ज करें।"),
            "general": ("Hello! Saathi helps with questions about pensions, Family ID, ration cards, certificates, PM-KISAN, mandi prices and weather. It does not guess answers about anything else." if english else "नमस्ते! साथी पेंशन, फैमिली आईडी, राशन कार्ड, प्रमाण पत्र, पीएम-किसान, मंडी के भाव और मौसम के सवालों में मदद करता है। इनके अलावा किसी बात का जवाब वह अंदाज़े से नहीं देता।"),
        }
        return self._outcome(intent=intent, reply=replies[intent])
