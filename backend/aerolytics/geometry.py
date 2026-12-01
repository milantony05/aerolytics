"""Spherical corridor geometry in nautical miles; points are (latitude, longitude)."""

from math import asin, atan2, ceil, cos, degrees, radians, sin, sqrt

RADIUS_NM = 3440.065


def distance_nm(a, b):
    lat1, lat2 = radians(a[0]), radians(b[0])
    value = (
        sin((lat2 - lat1) / 2) ** 2
        + cos(lat1) * cos(lat2) * sin(radians(b[1] - a[1]) / 2) ** 2
    )
    return 2 * RADIUS_NM * asin(min(1, sqrt(value)))


def bearing(a, b):
    la, lb, delta = radians(a[0]), radians(b[0]), radians(b[1] - a[1])
    return atan2(
        sin(delta) * cos(lb), cos(la) * sin(lb) - sin(la) * cos(lb) * cos(delta)
    )


def segment_distance(point, start, end):
    length = distance_nm(start, end)
    if length < 0.000001:
        return distance_nm(point, start)
    angular = distance_nm(start, point) / RADIUS_NM
    delta = bearing(start, point) - bearing(start, end)
    cross = asin(max(-1, min(1, sin(angular) * sin(delta))))
    along = atan2(sin(angular) * cos(delta), cos(angular)) * RADIUS_NM
    if along < 0 or along > length:
        return min(distance_nm(point, start), distance_nm(point, end))
    return abs(cross) * RADIUS_NM


def near_route(point, route, width=50):
    return any(segment_distance(point, a, b) <= width for a, b in zip(route, route[1:]))


def route_points(route, step_nm=25):
    points = [route[0]]
    for a, b in zip(route, route[1:]):
        distance = distance_nm(a, b)
        count = max(1, ceil(distance / step_nm))
        direction = bearing(a, b)
        lat, lon = map(radians, a)
        for index in range(1, count + 1):
            arc = distance * index / count / RADIUS_NM
            y = asin(
                max(
                    -1,
                    min(1, sin(lat) * cos(arc) + cos(lat) * sin(arc) * cos(direction)),
                )
            )
            x = lon + atan2(
                sin(direction) * sin(arc) * cos(lat), cos(arc) - sin(lat) * sin(y)
            )
            points.append((degrees(y), (degrees(x) + 180) % 360 - 180))
    return points


def polygon_hits_route(polygon, route, width=50):
    """Test containment and spherical edge proximity, including dateline polygons."""
    if len(polygon) < 3:
        return False
    edges = list(zip(polygon, polygon[1:] + polygon[:1]))
    for point in route_points(route, 10):
        lat, lon = point
        inside = False
        for a, b in edges:
            ax, bx = (a[1] - lon + 180) % 360 - 180, (b[1] - lon + 180) % 360 - 180
            if (a[0] > lat) != (b[0] > lat) and 0 < ax + (bx - ax) * (lat - a[0]) / (
                b[0] - a[0]
            ):
                inside = not inside
            if segment_distance(point, a, b) <= width:
                return True
        if inside:
            return True
    return False
