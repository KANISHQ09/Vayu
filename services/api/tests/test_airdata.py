import pytest

from app.modules import airdata


@pytest.mark.parametrize(
    ("pm25", "expected"),
    [(0, 0), (30, 50), (45, 75), (60, 100), (75, 150), (105, 250), (185, 350), (250, 400), (380, 500), (900, 500)],
)
def test_cpcb_golden_values(pm25, expected):
    assert airdata.cpcb_aqi(pm25) == expected


@pytest.mark.parametrize(
    ("pm25", "expected"), [(0, 0), (9, 50), (35.4, 100), (55.4, 150), (125.4, 200), (225.4, 300), (325.4, 500)]
)
def test_us_aqi_golden_values(pm25, expected):
    assert airdata.us_aqi(pm25) == expected


def test_aqi_takes_worst_pollutant():
    assert airdata.cpcb_aqi(20, 300) == 250
