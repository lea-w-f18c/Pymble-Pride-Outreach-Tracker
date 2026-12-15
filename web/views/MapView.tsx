import { useMemo } from "preact/hooks";
import { PlacesMap, type PlacedTeam } from "../components/PlacesMap";
import { Card, Empty, Muted, PageBar, Row, StatTiles } from "../components/ui";
import { mapEnabled, snapshot as snapshotSignal } from "../state/data";

export function MapView() {
  const snapshot = snapshotSignal.value;
  const placed = useMemo(
    () =>
      (snapshot?.helped_teams ?? []).filter(
        (t): t is PlacedTeam => t.lat !== null && t.lng !== null,
      ),
    [snapshot],
  );
  if (!snapshot) return null;

  return (
    <>
      <PageBar title="Map" />
      <StatTiles
        items={[
          { value: String(placed.length), label: "teams on the map" },
          { value: String(snapshot.helped_teams.length - placed.length), label: "not placed yet" },
        ]}
      />
      {snapshot.helped_teams.length > placed.length ? (
        <p class="mute">
          Not placed means the place was not found. Under Teams, check it reads like &ldquo;City,
          Country&rdquo; and choose Save place to try again.
        </p>
      ) : null}
      <Card>
        {mapEnabled.value ? (
          <PlacesMap teams={placed} />
        ) : (
          <div id="map">
            <p class="mute pad">
              The map is not set up yet. Add LOCATIONIQ_KEY to the Worker (see the README).
            </p>
          </div>
        )}
        <p class="mute">
          <a href="https://locationiq.com" target="_blank" rel="noopener">
            Search by LocationIQ.com
          </a>
        </p>
      </Card>
      <Card>
        <h2>Places</h2>
        {placed.map((team) => (
          <Row key={team.id}>
            <span>
              <b>{team.name}</b>{" "}
              <Muted>
                {team.program} #{team.number}
              </Muted>
            </span>
            <Muted>{team.location_text ?? ""}</Muted>
          </Row>
        ))}
        {placed.length === 0 ? (
          <Empty>No teams are placed yet. Add a place under Teams.</Empty>
        ) : null}
      </Card>
    </>
  );
}
