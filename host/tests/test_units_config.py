import pytest
from pydantic import ValidationError

from tiktik.config import Config
from tiktik.units import fmt_ns, parse_duration


@pytest.mark.parametrize("text,ns", [("500us", 500_000), ("2ms", 2_000_000), ("5s", 5_000_000_000),
                                     ("1.5 ms", 1_500_000), ("10ns", 10), ("3µs", 3_000)])
def test_parse_duration(text, ns):
    assert parse_duration(text) == ns


@pytest.mark.parametrize("bad", ["5", 5, "2 minutes", "", "ms", "-1ms"])
def test_parse_duration_rejects(bad):
    with pytest.raises(ValueError):
        parse_duration(bad)


def test_fmt():
    assert fmt_ns(31_200_000) == "31.20 ms"
    assert fmt_ns(200_000) == "200 µs"
    assert fmt_ns(2_000_000_000) == "2.00 s"


def _cfg(**contract):
    return Config.model_validate({"version": 1, "contracts": [contract]})


def test_unknown_key_is_an_error():
    with pytest.raises(ValidationError):
        _cfg(id="a", type="max_blocked", thread="x/*", max="1ms", typo=True)


def test_unknown_type_is_an_error():
    with pytest.raises(ValidationError):
        _cfg(id="a", type="nope", thread="x/*")


def test_event_selector_needs_exactly_one():
    with pytest.raises(ValidationError):
        _cfg(id="a", type="latency", **{"from": {}}, to={"mark": "b"}, max="1ms")


def test_duplicate_ids_rejected():
    c = {"id": "a", "type": "max_blocked", "thread": "x/*", "max": "1ms"}
    with pytest.raises(ValidationError):
        Config.model_validate({"version": 1, "contracts": [c, c]})
