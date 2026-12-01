import { useEffect, useMemo } from "react";
import { divIcon } from "leaflet";
import {
  MapContainer,
  TileLayer,
  Polyline,
  CircleMarker,
  Popup,
  Tooltip,
  Marker,
  Pane,
  useMap,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";
const routeBounds = { padding: [50, 50], maxZoom: 8, animate: false };
const colors = {
  Clear: "#2b8b71",
  Significant: "#e5b83e",
  Severe: "#d75150",
  Unknown: "#7f8ca1",
};
// Unwrap longitudes to draw the short crossing at the antimeridian.
function unwrap(points) {
  let previous = points[0]?.[1] || 0;
  return points.map(([lat, lon]) => {
    const fixed = ((lon - previous + 540) % 360) - 180 + previous;
    previous = fixed;
    return [lat, fixed];
  });
}
function Bounds({ points }) {
  const map = useMap();
  useEffect(() => {
    if (points.length) map.fitBounds(points, routeBounds);
  }, [map, points]);
  useEffect(() => {
    const observer = new ResizeObserver(() => {
      map.invalidateSize();
      if (points.length) map.fitBounds(points, routeBounds);
    });
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map, points]);
  return null;
}
const planeIcon = divIcon({
  className: "plane-marker",
  html: '<svg aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" d="M22 12c0-1-1-2-3-2h-4L7 3H4l4 7H5l-2-2H1l2 4-2 4h2l2-2h3l-4 7h3l8-7h4c2 0 3-1 3-2Z"/></svg>',
  iconSize: [22, 22],
  iconAnchor: [11, 11],
});

export default function RouteMap({ data, onSelect, satellite = false }) {
  const points = useMemo(() => unwrap(data?.route_geometry || []), [data]);
  return (
    <MapContainer
      center={[13.6, 77.6]}
      zoom={6}
      scrollWheelZoom={true}
      className="leaflet-map"
    >
      <TileLayer
        key={satellite ? "satellite" : "street"}
        attribution={
          satellite
            ? "Tiles &copy; Esri, Maxar, Earthstar Geographics"
            : "&copy; OpenStreetMap contributors"
        }
        url={
          satellite
            ? "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
            : "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        }
      />
      <Bounds points={points} />
      {points.length > 0 && (
        <>
          <Polyline
            positions={points}
            interactive={false}
            pathOptions={{ color: "#38bdf8", weight: 10, opacity: 0.24 }}
          />
          <Polyline
            positions={points}
            interactive={false}
            pathOptions={{ color: "#164663", weight: 6, opacity: 0.9 }}
          />
          <Polyline
            positions={points}
            interactive={false}
            pathOptions={{ color: "#a5ebff", weight: 3 }}
          />
          {points.length > 1 && (
            <Marker
              position={points[0]}
              icon={planeIcon}
              keyboard={false}
              interactive={false}
            />
          )}
        </>
      )}
      <Pane name="route-airports" style={{ zIndex: 450 }}>
        {data?.waypoints
          .filter((w) => w.coords)
          .map((w, i) => (
            <CircleMarker
              key={`${w.icao}-${i}`}
              center={[
                w.coords[0],
                points.length
                  ? points[0][1] +
                    ((w.coords[1] - points[0][1] + 540) % 360) -
                    180
                  : w.coords[1],
              ]}
              radius={7}
              pathOptions={{
                color: "#fff",
                weight: 3,
                fillColor: colors[w.category],
                fillOpacity: 1,
              }}
            >
              <Tooltip
                permanent
                direction="right"
                offset={[10, 0]}
                className="airport-label"
              >
                {w.icao}
              </Tooltip>
              <Popup>
                <strong>{w.icao}</strong>
                <br />
                {w.name}
                <br />
                {w.category}
              </Popup>
            </CircleMarker>
          ))}
      </Pane>
      {data?.reports
        .filter((r) => r.coords)
        .map((r) => (
          <CircleMarker
            key={r.id}
            center={[
              r.coords[0],
              points.length
                ? points[0][1] +
                  ((r.coords[1] - points[0][1] + 540) % 360) -
                  180
                : r.coords[1],
            ]}
            radius={4}
            pathOptions={{ color: colors[r.category], fillOpacity: 0.8 }}
            eventHandlers={{ click: () => onSelect(r) }}
          >
            <Popup>
              {r.station} · {r.product}
              <br />
              {r.category}
            </Popup>
          </CircleMarker>
        ))}
    </MapContainer>
  );
}
