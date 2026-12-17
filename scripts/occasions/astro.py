#!/usr/bin/env python3
"""Computes the dates of the lunar / solar festivals for the occasion calendar (2026-2030) for Delhi (IST, UTC+5:30).

Needs:  pip install ephem
This is an astronomical estimate (Lahiri ayanamsa, amanta months, tithi at the time of day each festival is observed). Panchang
editors sometimes choose the neighbouring day when a tithi straddles two days, and Eid follows moon *sighting*, so the calendar tells
staff to confirm and every date is editable in /admin/occasions.
"""
import datetime as dt
import math
import ephem

LAT, LON, ELEV = "28.6139", "77.2090", 216
IST = dt.timedelta(hours=5, minutes=30)


def utc_from_local(d: dt.date, hh: float) -> dt.datetime:
    h = int(hh)
    m = int(round((hh - h) * 60))
    return dt.datetime(d.year, d.month, d.day, h, m) - IST


def ecl_lon(body_cls, when_utc: dt.datetime) -> float:
    b = body_cls(when_utc)
    e = ephem.Ecliptic(b, epoch=when_utc)
    return math.degrees(float(e.lon)) % 360


def ayanamsa(when_utc: dt.datetime) -> float:
    # Lahiri: 23d51'11" at J2000, precessing ~50.29"/yr
    years = (when_utc - dt.datetime(2000, 1, 1, 12)).days / 365.2425
    return 23.853 + years * (50.29 / 3600.0)


def sid_sun(when_utc):
    return (ecl_lon(ephem.Sun, when_utc) - ayanamsa(when_utc)) % 360


def sid_moon(when_utc):
    return (ecl_lon(ephem.Moon, when_utc) - ayanamsa(when_utc)) % 360


def tithi(when_utc) -> int:
    d = (ecl_lon(ephem.Moon, when_utc) - ecl_lon(ephem.Sun, when_utc)) % 360
    return int(d // 12) + 1  # 1..30 (15 purnima, 30 amavasya)


def sunset_local_hour(d: dt.date) -> float:
    o = ephem.Observer()
    o.lat, o.lon, o.elevation = LAT, LON, ELEV
    o.date = utc_from_local(d, 12)
    ss = o.next_setting(ephem.Sun()).datetime() + IST
    return ss.hour + ss.minute / 60


def sunrise_local_hour(d: dt.date) -> float:
    o = ephem.Observer()
    o.lat, o.lon, o.elevation = LAT, LON, ELEV
    o.date = utc_from_local(d, 0)
    sr = o.next_rising(ephem.Sun()).datetime() + IST
    return sr.hour + sr.minute / 60


MONTHS = ["Vaishakha", "Jyeshtha", "Ashadha", "Shravana", "Bhadrapada", "Ashvin", "Kartik", "Margashirsha", "Pausha", "Magha", "Phalguna", "Chaitra"]
# amanta month named by the sidereal sign the Sun is in at the beginning new moon (0 = Mesha)


def new_moons(y0: int, y1: int):
    d = ephem.Date(dt.datetime(y0, 1, 1) - dt.timedelta(days=40))
    out = []
    end = ephem.Date(dt.datetime(y1 + 1, 1, 31))
    while d < end:
        d = ephem.next_new_moon(d)
        out.append(d.datetime())
        d = ephem.Date(d + 1)
    return out


class LunarCal:
    def __init__(self, y0, y1):
        self.nm = new_moons(y0, y1)
        self.sign = [int(sid_sun(t) // 30) for t in self.nm]

    def month_at(self, when_utc):
        """(name, is_adhika) of the amanta month containing the moment"""
        for i in range(len(self.nm) - 1):
            if self.nm[i] <= when_utc < self.nm[i + 1]:
                s = self.sign[i]
                adhika = self.sign[i] == self.sign[i + 1]
                return MONTHS[s % 12], adhika
        raise ValueError("outside range")


def find(cal: LunarCal, year: int, month: str, tithi_n: int, at_hour, nija_only=True, hour_fn=None):
    """Dates in `year` when the (amanta) month is `month` and the tithi prevailing at `at_hour` (local) equals tithi_n."""
    hits = []
    d = dt.date(year, 1, 1)
    while d.year == year:
        hh = hour_fn(d) if hour_fn else at_hour
        w = utc_from_local(d, hh)
        try:
            mname, adh = cal.month_at(w)
        except ValueError:
            d += dt.timedelta(days=1)
            continue
        if mname == month and (not adh or not nija_only) and tithi(w) == tithi_n:
            hits.append(d)
        d += dt.timedelta(days=1)
    return hits


def sankranti(year: int, target_sign: int):
    """UTC moment the sidereal Sun enters sign `target_sign` (0..11) in/around `year`."""
    lo = dt.datetime(year, 1, 1)
    t = lo
    step = dt.timedelta(hours=6)
    prev = sid_sun(t) // 30
    while t.year <= year:
        t2 = t + step
        cur = sid_sun(t2) // 30
        if cur != prev and int(cur) == target_sign:
            a, b = t, t2
            for _ in range(24):
                m = a + (b - a) / 2
                if int(sid_sun(m) // 30) == target_sign:
                    b = m
                else:
                    a = m
            return b
        prev, t = cur, t2
    return None


def sankranti_day(year, sign):
    m = sankranti(year, sign)
    local = m + IST
    day = local.date()
    # punya kala runs until sunset; if the Sun enters after ~17:30 the observance moves to the next day
    if local.hour + local.minute / 60 > 17.5:
        day += dt.timedelta(days=1)
    return day, local


def onam(year):
    d = dt.date(year, 8, 1)
    best = []
    while d < dt.date(year, 10, 5):
        w = utc_from_local(d, 6.5)
        if int(sid_sun(w) // 30) == 4:  # Simha (Chingam)
            if 280 <= sid_moon(w) < 293.3334:  # Shravana nakshatra
                best.append(d)
        d += dt.timedelta(days=1)
    return best


def jdn(d: dt.date) -> int:
    a = (14 - d.month) // 12
    y = d.year + 4800 - a
    m = d.month + 12 * a - 3
    return d.day + (153 * m + 2) // 5 + 365 * y + y // 4 - y // 100 + y // 400 - 32045


def islamic_from_greg(d: dt.date):
    """Tabular (Kuwaiti) Islamic date, only used to *name* the month a sighted crescent starts."""
    n = jdn(d) - 1948440 + 10632
    q = (n - 1) // 10631
    n = n - 10631 * q + 354
    j = ((10985 - n) // 5316) * ((50 * n) // 17719) + (n // 5670) * ((43 * n) // 15238)
    n = n - ((30 - j) // 15) * ((17719 * j) // 50) - (j // 16) * ((15238 * j) // 43) + 29
    m = (24 * n) // 709
    dd = n - (709 * m) // 24
    return 30 * q + j - 30, m, dd


def hijri_firsts(y0, y1):
    """First days of Hijri months for the Delhi sighting estimate: the first evening after conjunction on which the moon at sunset is
    >= 18 h old, then the following day is the 1st."""
    out = {}
    for nm in new_moons(y0, y1):
        d = (nm + IST).date()
        for k in range(0, 3):
            day = d + dt.timedelta(days=k)
            ss = utc_from_local(day, sunset_local_hour(day))
            age_h = (ss - nm).total_seconds() / 3600
            if age_h >= 18:
                first = day + dt.timedelta(days=1)
                # which Hijri month is that? use the tabular calendar around the date
                y, m, dd = islamic_from_greg(first)
                if dd > 15:
                    m += 1
                    if m == 13:
                        m, y = 1, y + 1
                out[(y, m)] = first
                break
    return out


def nth_weekday(year, month, weekday, n):
    d = dt.date(year, month, 1)
    c = 0
    while True:
        if d.weekday() == weekday:
            c += 1
            if c == n:
                return d
        d += dt.timedelta(days=1)


def find_any(cal: LunarCal, year: int, month: str, tithi_n: int, hours=(None, 12, 11, 13, 10, 14, 9, 15, 6)):
    """Like find(), trying several times of day until the tithi prevails on some day (a kshaya tithi never touches sunrise)."""
    for h in hours:
        hits = find(cal, year, month, tithi_n, 12, hour_fn=sunrise_local_hour) if h is None else find(cal, year, month, tithi_n, h)
        if hits:
            return hits
    return []
