import { useState } from "preact/hooks";
import type { Snapshot, Stats, TeamRanking } from "../../src/shared/types";
import { Actions, Card, Empty, MeterRows, PageBar, StatTiles, TableWrap } from "../components/ui";
import { downloadCsv } from "../lib/actions";
import { client } from "../lib/client";
import { sessionsForTeam } from "../lib/derive";
import { formatHours, formatNumber } from "../lib/format";
import { useAction, useLoad } from "../lib/hooks";
import { snapshot as snapshotSignal } from "../state/data";
import { isMentor } from "../state/session";

const EXPORTS = [
  ["activities", "Sessions"],
  ["hour_entries", "Hours by entry"],
  ["students", "Hours by student"],
  ["teams", "Team ranking"],
  ["months", "By month"],
  ["types", "By type"],
] as const;

function RankingDetail({ team, snapshot }: { team: TeamRanking; snapshot: Snapshot }) {
  const sessions = sessionsForTeam(snapshot.activities, team.team_id);
  return (
    <tr>
      <td colSpan={7} style={{ background: "var(--bg)" }}>
        {sessions.length > 0 ? (
          <TableWrap>
            <tr>
              <th>Date</th>
              <th>Approved session</th>
              <th>Hours for this team</th>
              <th>People reached</th>
              <th>Teams reached</th>
            </tr>
            {sessions.map(({ activity, minutes }) => (
              <tr key={activity.id}>
                <td>{activity.date}</td>
                <td>{activity.name}</td>
                <td>{formatHours(minutes)}</td>
                <td>{formatNumber(activity.people_reached)}</td>
                <td>{formatNumber(activity.other_teams_helped)}</td>
              </tr>
            ))}
          </TableWrap>
        ) : (
          <span class="mute">No approved sessions yet.</span>
        )}
      </td>
    </tr>
  );
}

function Ranking({ stats, snapshot }: { stats: Stats; snapshot: Snapshot }) {
  const [openTeam, setOpenTeam] = useState<number | null>(null);
  if (stats.team_ranking.length === 0) return <Empty>No teams yet.</Empty>;

  return (
    <TableWrap>
      <tr>
        <th>#</th>
        <th>Team</th>
        <th>Hours</th>
        <th>Sessions</th>
        <th>People reached</th>
        <th>Teams helped</th>
        <th />
      </tr>
      {stats.team_ranking.flatMap((team) => [
        <tr key={team.team_id}>
          <td>
            <b>{team.rank}</b>
          </td>
          <td>
            {team.program} #{team.number} {team.name}
          </td>
          <td>{formatHours(team.hours * 60)}</td>
          <td>{team.activities}</td>
          <td>{formatNumber(team.people_reached)}</td>
          <td>{formatNumber(team.teams_helped)}</td>
          <td>
            <button
              class="s"
              onClick={() => {
                setOpenTeam(openTeam === team.team_id ? null : team.team_id);
              }}
            >
              {openTeam === team.team_id ? "Hide" : "Details"}
            </button>
          </td>
        </tr>,
        openTeam === team.team_id ? (
          <RankingDetail key={`${String(team.team_id)}-detail`} team={team} snapshot={snapshot} />
        ) : null,
      ])}
    </TableWrap>
  );
}

function Downloads() {
  const { run, busy } = useAction();
  return (
    <Card>
      <h2>Download for spreadsheets</h2>
      <Actions>
        {EXPORTS.map(([name, label]) => (
          <button
            key={name}
            class="s"
            disabled={busy}
            onClick={() => void run(() => downloadCsv(name))}
          >
            {label}
          </button>
        ))}
      </Actions>
    </Card>
  );
}

export function SummaryView() {
  const snapshot = snapshotSignal.value;
  const { state } = useLoad(() => client.stats());
  if (!snapshot || state.status === "loading") return <p class="mute">Loading...</p>;
  if (state.status === "error") return null;

  const stats = state.data;
  const { totals } = stats;
  return (
    <>
      <PageBar title="Summary" />
      <StatTiles
        items={[
          { value: formatHours(totals.hours * 60), label: "hours of outreach" },
          { value: formatNumber(totals.activities), label: "approved sessions" },
          { value: formatNumber(totals.people_reached), label: "people reached" },
          { value: formatNumber(totals.teams_helped), label: "teams reached" },
          { value: formatNumber(totals.students), label: "students" },
          {
            value: formatNumber(totals.pending_activities + totals.pending_hours),
            label: "waiting for approval",
          },
        ]}
      />
      <Card>
        <h2>Team ranking</h2>
        <Ranking stats={stats} snapshot={snapshot} />
        <h3>How the ranking works</h3>
        <p class="mute">
          Teams are ranked by approved hours. If two teams have the same hours, the one with more
          sessions ranks higher, then more people reached, then more teams helped. Only approved
          sessions and approved student hours count. Hours a student gives to several teams count
          for each of those teams, but only once in the overall total. Everything is worked out from
          the saved records, and the ranking updates as sessions and hours are added, changed or
          approved. Choose Details to see the sessions behind a team&rsquo;s numbers.
        </p>
      </Card>
      <Card>
        <h2>Hours by month</h2>
        <MeterRows rows={stats.by_month.map((r) => ({ label: r.month, hours: r.hours }))} />
      </Card>
      <Card>
        <h2>Hours by type</h2>
        <MeterRows rows={stats.by_type.map((r) => ({ label: r.type, hours: r.hours }))} />
      </Card>
      <Card>
        <h2>Top students</h2>
        <MeterRows
          rows={stats.top_students
            .filter((s) => s.hours > 0)
            .map((s) => ({ label: s.name, hours: s.hours }))}
        />
      </Card>
      {isMentor.value ? <Downloads /> : null}
    </>
  );
}
