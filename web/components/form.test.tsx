import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { useState } from "preact/hooks";
import { afterEach, describe, expect, it } from "vitest";
import { DurationPicker, TeamChecklist } from "./form";

afterEach(cleanup);

const teams = [
  { id: 1, program: "FRC", number: "6510", name: "Pymble Pride" },
  { id: 2, program: "FTC", number: "23636", name: "Pymble Bees" },
] as const;

function Duration({ start }: { start: number }) {
  const [minutes, setMinutes] = useState(start);
  return (
    <>
      <DurationPicker minutes={minutes} onChange={setMinutes} />
      <output>{minutes}</output>
    </>
  );
}

describe("DurationPicker", () => {
  it("reports one number of minutes as hours and minutes change", () => {
    render(<Duration start={0} />);
    fireEvent.change(screen.getByLabelText("Hours"), { target: { value: "2" } });
    fireEvent.change(screen.getByLabelText("Minutes"), { target: { value: "45" } });
    expect(screen.getByRole("status").textContent).toBe("165");
  });

  it("keeps showing a claim saved with an unusual number of minutes", () => {
    render(<Duration start={80} />);
    expect(screen.getByLabelText<HTMLSelectElement>("Hours").value).toBe("1");
    expect(screen.getByLabelText<HTMLSelectElement>("Minutes").value).toBe("20");
  });
});

describe("TeamChecklist", () => {
  function Checklist() {
    const [selected, setSelected] = useState<number[]>([1]);
    return (
      <>
        <TeamChecklist label="Teams" teams={teams} selected={selected} onChange={setSelected} />
        <output>{selected.join(",")}</output>
      </>
    );
  }

  it("ticks and unticks teams", () => {
    render(<Checklist />);
    const bees = screen.getByLabelText(/Pymble Bees/);
    const pride = screen.getByLabelText(/Pymble Pride/);
    expect((pride as HTMLInputElement).checked).toBe(true);
    expect((bees as HTMLInputElement).checked).toBe(false);

    fireEvent.click(bees);
    expect(screen.getByRole("status").textContent).toBe("1,2");
    fireEvent.click(pride);
    expect(screen.getByRole("status").textContent).toBe("2");
  });
});
