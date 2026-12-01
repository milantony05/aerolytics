import { useState } from "react";
import airports from "./airports.json";

const aliases = { VOBL: "Bangalore", VOCI: "Cochin", VOHS: "Shamshabad" };
const knownCodes = new Set(airports.map(([icao]) => icao));

function findAirports(query) {
  const exact = [];
  const partial = [];
  for (const airport of airports) {
    const [icao, iata, city, name] = airport;
    const exactCode = [icao, iata].some((code) => code.toLowerCase() === query);
    const fields = [icao, iata, city, name, aliases[icao] || ""].map((value) =>
      value.toLowerCase(),
    );
    if (exactCode || fields.includes(query)) exact.push(airport);
    else if (fields.some((value) => value.includes(query)))
      partial.push(airport);
  }
  return [...exact, ...partial].slice(0, 6);
}

export default function RouteInput({ value, onChange, onSubmit, placeholder }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const parts = value.trimStart().split(/[\s,]+/);
  let prefixLength = 0;
  while (
    prefixLength < parts.length - 1 &&
    (knownCodes.has(parts[prefixLength].toUpperCase()) ||
      /^[A-Z]{4}$/.test(parts[prefixLength]))
  ) {
    prefixLength += 1;
  }
  const query = parts.slice(prefixLength).join(" ").trim().toLowerCase();
  const options =
    open && query.length >= 2 && !knownCodes.has(query.toUpperCase())
      ? findAirports(query)
      : [];

  function select(icao) {
    onChange(
      [...parts.slice(0, prefixLength), icao].join(" ").toUpperCase() + " ",
    );
    setOpen(false);
    setActive(-1);
  }

  function handleKey(event) {
    if (event.key === "Escape" && open) {
      setOpen(false);
    } else if (options.length && ["ArrowDown", "ArrowUp"].includes(event.key)) {
      event.preventDefault();
      const direction = event.key === "ArrowDown" ? 1 : -1;
      setActive(
        active < 0 && direction < 0
          ? options.length - 1
          : (active + direction + options.length) % options.length,
      );
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (options.length) select(options[Math.max(0, active)][0]);
      else onSubmit();
    }
  }

  return (
    <div className="airport-search">
      <input
        id="route"
        aria-label="Route airports"
        role="combobox"
        className="route-input"
        value={value}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onChange={(event) => {
          onChange(event.target.value);
          setActive(-1);
          setOpen(true);
        }}
        onKeyDown={handleKey}
        aria-autocomplete="list"
        aria-expanded={options.length > 0}
        aria-controls={options.length ? "airport-options" : undefined}
        aria-activedescendant={
          options[active] ? `airport-${options[active][0]}` : undefined
        }
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
      />
      {options.length > 0 && (
        <ul
          className="airport-options"
          id="airport-options"
          role="listbox"
          aria-label="Airport suggestions"
        >
          {options.map(([icao, iata, city, name], index) => (
            <li
              key={icao}
              id={`airport-${icao}`}
              role="option"
              aria-selected={active === index}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => select(icao)}
            >
              <span>
                <strong>{city}</strong>
                <small>{name}</small>
              </span>
              <span className="airport-codes">
                {[iata, icao].filter(Boolean).join(" · ")}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
