from app.intent import classify_intent


def test_human_phrase_wins():
    assert classify_intent("मुझे किसी इंसान से बात करनी है") == "human"


def test_negated_human_is_not_escalated():
    assert classify_intent("मुझे किसी इंसान से बात नहीं करनी") != "human"


def test_word_boundary_avoids_substring_match():
    assert classify_intent("personal finance advice") == "general"


def test_hindi_farming_terms():
    assert classify_intent("कल बारिश होगी क्या") == "farming"


def test_scheme_precedes_generic_farming_context():
    assert classify_intent("किसान की सरकारी योजना बताओ") == "scheme"


def test_every_haryana_district_is_understood_in_both_scripts():
    from app.intent import DISTRICTS, extract_farming_entities

    assert len(DISTRICTS) == 22
    for name, (hindi, latitude, longitude, _) in DISTRICTS.items():
        assert extract_farming_entities(f"{name} mandi").district == name
        assert extract_farming_entities(f"{hindi} मंडी में प्याज का भाव").district == name
        assert 27.6 < latitude < 31.0 and 74.4 < longitude < 77.7, name


def test_crop_names_people_use_reach_the_dataset_name():
    from app.intent import extract_farming_entities

    for said, crop in {"प्याज": "Onion", "नरमा": "Cotton", "जीरी": "Paddy", "bajra": "Bajra(Pearl Millet/Cumbu)", "aloo": "Potato"}.items():
        assert extract_farming_entities(f"आज {said} का भाव").commodity == crop
