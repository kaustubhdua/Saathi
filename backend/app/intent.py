import re

from .schemas import Intent


_RULES: tuple[tuple[Intent, tuple[str, ...]], ...] = (
    ("human", ("human", "volunteer", "person", "इंसान", "व्यक्ति", "आदमी", "अधिकारी", "मानव")),
    ("task", ("remind", "reminder", "callback", "याद", "रिमाइंड", "बाद में")),
    ("scheme", ("scholarship", "scheme", "yojana", "pension", "subsidy", "eligibility", "pmfby", "fasal bima", "crop insurance", "लाभ", "छात्रवृत्ति", "योजना", "पेंशन", "पात्र", "फसल बीमा")),
    ("farming", ("mandi", "wheat", "weather", "rain", "crop", "farmer", "bhav", "barish", "baarish", "mausam", "भाव", "गेहूं", "मंडी", "मौसम", "बारिश", "बरसेगा", "बरसेगी", "बरसै", "फसल", "किसान")),
    ("document", ("document", "notice", "certificate", "letter", "दस्तावेज", "दस्तावेज़", "कागज", "नोटिस", "प्रमाण पत्र", "चिट्ठी")),
)

_HINDI_NEGATION = re.compile(r"(?:नहीं|मत|ना)")
_HUMAN_TERMS = r"(?:इंसान|व्यक्ति|अधिकारी|मानव|human|volunteer|person)"


def _contains_keyword(text: str, keyword: str) -> bool:
    pattern = re.escape(keyword).replace(r"\ ", r"\s+")
    return re.search(rf"(?<![\w]){pattern}(?![\w])", text, flags=re.UNICODE) is not None


def _human_request_is_negated(text: str) -> bool:
    # Only a negation after the human term is treated as refusal.
    # This preserves phrases such as "agent नहीं, इंसान चाहिए".
    for match in re.finditer(_HUMAN_TERMS, text):
        after = text[match.end():min(len(text), match.end() + 32)]
        if _HINDI_NEGATION.search(after):
            return True
    return False


def classify_intent(message: str) -> Intent:
    text = re.sub(r"\s+", " ", message.casefold()).strip()
    for intent, keywords in _RULES:
        if intent == "human" and _human_request_is_negated(text):
            continue
        if any(_contains_keyword(text, keyword) for keyword in keywords):
            return intent
    return "general"


from dataclasses import dataclass


@dataclass(frozen=True)
class FarmingEntities:
    commodity: str | None = None
    state: str | None = None
    district: str | None = None
    market: str | None = None


CROPS: dict[str, tuple[str, tuple[str, ...]]] = {
    # AGMARKNET name: Hindi name, other spellings. A name the dataset does not know returns no price, never a guess.
    "Wheat": ("गेहूं", ("गेहूं", "गेहूँ", "gehu", "gehun", "kanak", "कनक", "wheat",)),
    "Paddy": ("धान", ("धान", "rice", "चावल", "जीरी", "dhan", "jiri", "chawal", "paddy",)),
    "Mustard": ("सरसों", ("सरसों", "sarso", "sarson", "mustard",)),
    "Potato": ("आलू", ("आलू", "aloo", "aalu", "alu", "potato",)),
    "Tomato": ("टमाटर", ("टमाटर", "tamatar", "tomato",)),
    "Onion": ("प्याज", ("प्याज", "प्याज़", "pyaz", "pyaaz", "pyaj", "onion",)),
    "Cotton": ("कपास", ("कपास", "नरमा", "kapas", "narma", "cotton",)),
    "Maize": ("मक्का", ("मक्का", "मक्की", "makka", "corn", "makki", "maize",)),
    "Bajra(Pearl Millet/Cumbu)": ("बाजरा", ("बाजरा", "bajra", "pearl millet",)),
    "Barley (Jau)": ("जौ", ("जौ", "jau", "barley",)),
    "Bengal Gram(Gram)(Whole)": ("चना", ("चना", "chana", "gram", "chickpea",)),
    "Garlic": ("लहसुन", ("लहसुन", "lahsun", "lehsun", "garlic",)),
    "Cauliflower": ("फूलगोभी", ("फूलगोभी", "गोभी", "gobhi", "phool gobhi", "cauliflower",)),
    "Carrot": ("गाजर", ("गाजर", "gajar", "carrot",)),
    "Kinnow": ("किन्नू", ("किन्नू", "kinnu", "kinnow",)),
}

DISTRICTS: dict[str, tuple[str, float, float, tuple[str, ...]]] = {
    # Haryana district: Hindi name, headquarters latitude and longitude (for weather), other spellings.
    "Ambala": ("अंबाला", 30.378, 76.776, ("अंबाला", "ambala", "अम्बाला",)),
    "Bhiwani": ("भिवानी", 28.793, 76.139, ("भिवानी", "bhiwani",)),
    "Charkhi Dadri": ("चरखी दादरी", 28.592, 76.265, ("चरखी दादरी", "charkhi dadri", "दादरी", "dadri",)),
    "Faridabad": ("फरीदाबाद", 28.409, 77.318, ("फरीदाबाद", "faridabad", "फ़रीदाबाद",)),
    "Fatehabad": ("फतेहाबाद", 29.515, 75.455, ("फतेहाबाद", "fatehabad", "फ़तेहाबाद",)),
    "Gurugram": ("गुरुग्राम", 28.459, 77.027, ("गुरुग्राम", "gurugram", "गुड़गांव", "गुड़गाँव", "gurgaon",)),
    "Hisar": ("हिसार", 29.149, 75.722, ("हिसार", "hisar", "hissar",)),
    "Jhajjar": ("झज्जर", 28.606, 76.657, ("झज्जर", "jhajjar",)),
    "Jind": ("जींद", 29.316, 76.315, ("जींद", "jind",)),
    "Kaithal": ("कैथल", 29.801, 76.399, ("कैथल", "kaithal",)),
    "Karnal": ("करनाल", 29.686, 76.99, ("करनाल", "karnal",)),
    "Kurukshetra": ("कुरुक्षेत्र", 29.97, 76.878, ("कुरुक्षेत्र", "kurukshetra",)),
    "Mahendragarh": ("महेंद्रगढ़", 28.269, 76.152, ("महेंद्रगढ़", "mahendragarh", "महेन्द्रगढ़", "नारनौल", "narnaul",)),
    "Nuh": ("नूंह", 28.103, 77.001, ("नूंह", "nuh", "नूह", "मेवात", "mewat",)),
    "Palwal": ("पलवल", 28.144, 77.326, ("पलवल", "palwal",)),
    "Panchkula": ("पंचकूला", 30.694, 76.861, ("पंचकूला", "panchkula", "पंचकुला",)),
    "Panipat": ("पानीपत", 29.391, 76.963, ("पानीपत", "panipat",)),
    "Rewari": ("रेवाड़ी", 28.197, 76.617, ("रेवाड़ी", "rewari", "रेवाडी",)),
    "Rohtak": ("रोहतक", 28.895, 76.607, ("रोहतक", "rohtak",)),
    "Sirsa": ("सिरसा", 29.535, 75.029, ("सिरसा", "sirsa",)),
    "Sonipat": ("सोनीपत", 28.993, 77.015, ("सोनीपत", "sonipat", "sonepat",)),
    "Yamunanagar": ("यमुनानगर", 30.129, 77.267, ("यमुनानगर", "yamunanagar", "जगाधरी", "jagadhri",)),
}

_COMMODITY_ALIASES = {alias: name for name, (_, aliases) in CROPS.items() for alias in aliases}
_DISTRICT_ALIASES = {alias: name for name, (*_, aliases) in DISTRICTS.items() for alias in aliases}


_ROMAN_HINDI = frozenset(
    "hai hain ka ki ke ko se mein me mera meri mere kya kaise kyon kyu kab kahan kitna kitni batao bataiye mandi bhav aaj kal "
    "barish baarish mausam hoga hogi nahi nahin aur liye chahiye kisan yojana namaste mujhe".split()
) - {"me", "mandi"}


def is_english(message: str) -> bool:
    """True only for plain English, so Hinglish speakers keep getting Hindi."""
    words = re.findall(r"[a-z]+", message.casefold())
    return bool(words) and not re.search(r"[\u0900-\u097F]", message) and not _ROMAN_HINDI.intersection(words)


def hindi_name(name: str) -> str:
    """The Hindi word for a crop or district, or the name unchanged."""
    return CROPS[name][0] if name in CROPS else DISTRICTS[name][0] if name in DISTRICTS else name


def extract_farming_entities(message: str) -> FarmingEntities:
    text = re.sub(r"\s+", " ", message.casefold()).strip()
    commodity = next((value for alias, value in _COMMODITY_ALIASES.items() if _contains_keyword(text, alias)), None)
    district = next((value for alias, value in _DISTRICT_ALIASES.items() if _contains_keyword(text, alias)), None)
    state = "Haryana" if district or any(_contains_keyword(text, x) for x in ("haryana", "हरियाणा")) else None

    market = None
    if district:
        # A district followed/preceded by mandi/bazaar is a strong enough market
        # signal for the prototype; otherwise leave market unspecified.
        for alias, normalized in _DISTRICT_ALIASES.items():
            if normalized == district and re.search(rf"{re.escape(alias)}\s*(?:मंडी|mandi|market|बाजार|bazaar)", text):
                market = district
                break

    return FarmingEntities(commodity=commodity, state=state, district=district, market=market)
