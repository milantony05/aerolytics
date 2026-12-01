import { useEffect, useState } from "react";
import { divIcon } from "leaflet";
import {
  MapContainer,
  TileLayer,
  Polyline,
  CircleMarker,
  Popup,
  Marker,
  useMap,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";
const colors = {
  Clear: "#2b8b71",
  Significant: "#c88b2f",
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
    if (points.length) map.fitBounds(points, { padding: [50, 50], maxZoom: 8 });
  }, [map, points]);
  return null;
}
function AnimatedPlane({ points }) {
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    if (points.length < 2) return;
    const timer = setInterval(
      () => setProgress((value) => (value + 0.003) % 1),
      70,
    );
    return () => clearInterval(timer);
  }, [points.length]);
  if (points.length < 2) return null;
  const position = progress * (points.length - 1),
    index = Math.min(Math.floor(position), points.length - 2),
    fraction = position - index;
  const lat =
    points[index][0] + (points[index + 1][0] - points[index][0]) * fraction;
  const lon =
    points[index][1] + (points[index + 1][1] - points[index][1]) * fraction;
  const marker = divIcon({
    className: "",
    html: '<span class="plane-marker" aria-hidden="true">✈</span>',
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });
  return (
    <Marker position={[lat, lon]} icon={marker}>
      <Popup>
        Illustrative flight path animation · not live aircraft position
      </Popup>
    </Marker>
  );
}
export default function RouteMap({ data, onSelect, satellite = false }) {
  const points = unwrap(data?.route_geometry || []);
  return (
    <MapContainer
      center={[36, -121]}
      zoom={5}
      scrollWheelZoom={false}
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
      {points.length > 0 && (
        <>
          <Polyline
            positions={points}
            pathOptions={{
              color: "#7ab2ff",
              weight: 4,
              dashArray: "12 10",
              className: "route-line-animated",
            }}
          />
          <Bounds points={points} />
          <AnimatedPlane points={points} />
        </>
      )}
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
            <Popup>
              <strong>{w.icao}</strong>
              <br />
              {w.name}
              <br />
              {w.category}
            </Popup>
          </CircleMarker>
        ))}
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
