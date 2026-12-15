import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "preact/hooks";
import type { HelpedTeam } from "../../src/shared/types";
import { client } from "../lib/client";

export interface PlacedTeam extends HelpedTeam {
  lat: number;
  lng: number;
}

/**
 * Map tiles that load through our own API. The server adds the LocationIQ key, so it never
 * appears in the page, the network log or a tile URL. Each tile is fetched with the sign-in
 * header and shown from a temporary object URL.
 */
class ApiTileLayer extends L.TileLayer {
  constructor(options: L.TileLayerOptions) {
    super("", options);
  }

  override createTile(coords: L.Coords, done: L.DoneCallback): HTMLElement {
    const tile = document.createElement("img");
    tile.alt = "";
    tile.setAttribute("role", "presentation");
    client
      .mapTile(coords.z, coords.x, coords.y)
      .then((blob) => {
        tile.onload = () => {
          URL.revokeObjectURL(tile.src);
          done(undefined, tile);
        };
        tile.src = URL.createObjectURL(blob);
      })
      .catch((error: unknown) => {
        done(error instanceof Error ? error : new Error("Tile failed"), tile);
      });
    return tile;
  }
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

/** LocationIQ map tiles (through our API) with one red dot per team we have helped. */
export function PlacesMap({ teams }: { teams: PlacedTeam[] }) {
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!container.current) return;
    const map = L.map(container.current).setView([-25, 134], 3);
    new ApiTileLayer({
      maxZoom: 18,
      attribution:
        '&copy; <a href="https://locationiq.com">LocationIQ</a> &copy; OpenStreetMap contributors',
    }).addTo(map);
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
  }, [teams]);

  return <div id="map" ref={container} />;
}
