import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { test, expect, vi } from "vitest";
import RouteInput from "./RouteInput.jsx";

test.each([
  ["Bangalore", "Bengaluru", "Kempegowda", "BLR", "VOBL"],
  ["BLR", "Bengaluru", "Kempegowda", "BLR", "VOBL"],
  ["Kochi", "Kochi", "Cochin International Airport", "COK", "VOCI"],
  ["COK", "Kochi", "Cochin International Airport", "COK", "VOCI"],
])(
  "finds %s and appends the selected airport in order",
  async (query, city, name, iata, icao) => {
    const onSubmit = vi.fn();
    function Form() {
      const [value, setValue] = useState("VOHS ");
      return (
        <RouteInput value={value} onChange={setValue} onSubmit={onSubmit} />
      );
    }
    const user = userEvent.setup();
    render(<Form />);
    const input = screen.getByRole("combobox");
    await user.type(input, query);
    const choice = screen.getByRole("option", {
      name: new RegExp(city + ".*" + name + ".*" + iata + ".*" + icao),
    });
    if (query === "BLR") await user.keyboard("{ArrowDown}{Enter}");
    else await user.click(choice);
    expect(input).toHaveValue("VOHS " + icao + " ");
    expect(onSubmit).not.toHaveBeenCalled();
  },
);
