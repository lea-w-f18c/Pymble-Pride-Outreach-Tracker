import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "preact/hooks";
import type { HelpedTeam } from "../../src/shared/types";

export interface PlacedTeam extends HelpedTeam {
  lat: number;
  lng: number;
}

/** A popup built from text nodes, so team names are never interpreted as HTML. */
function popupFor(team: PlacedTeam): HTMLElement {
  const box = document.createElement("div");
  const name = document.createElement("b");
  name.textContent = team.name;
  box.append(
    name,
    document.createElement("br"),
    `${team.program} #${team.number}`,
    document.createElement("br"),
    team.location_text ?? "",
  );
  return box;
}

/** LocationIQ map tiles with one red dot per team we have helped. */
export function PlacesMap({ teams, mapKey }: { teams: PlacedTeam[]; mapKey: string }) {
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!container.current) return;
    const map = L.map(container.current).setView([-25, 134], 3);
    L.tileLayer(
      `https://{s}-tiles.locationiq.com/v2/obk/r/{z}/{x}/{y}.png?key=${encodeURIComponent(mapKey)}`,
      {
        maxZoom: 18,
        attribution:
          '&copy; <a href="https://locationiq.com">LocationIQ</a> &copy; OpenStreetMap contributors',
      },
    ).addTo(map);
    for (const team of teams) {
      L.circleMarker([team.lat, team.lng], { radius: 8, color: "#c8161d", fillOpacity: 0.8 })
        .addTo(map)
        .bindPopup(popupFor(team));
    }
    if (teams.length > 0) {
      map.fitBounds(
        teams.map((t): [number, number] => [t.lat, t.lng]),
        { padding: [30, 30], maxZoom: 10 },
      );
    }
    return () => {
      map.remove();
    };
  }, [teams, mapKey]);

  return <div id="map" ref={container} />;
}
