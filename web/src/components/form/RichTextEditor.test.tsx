import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { RichTextEditor } from "./RichTextEditor";

function Harness({ initial, onChange }: { initial: string; onChange?: (v: string) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <RichTextEditor
      label="Goals"
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange?.(next);
      }}
    />
  );
}

it("opens as rich text and does not rewrite a value nobody edited", async () => {
  const onChange = vi.fn();
  render(<Harness initial="Be **clear**." onChange={onChange} />);
  const box = await screen.findByRole("textbox", { name: "Goals" });
  expect(box.querySelector("strong")).toHaveTextContent("clear");
  expect(onChange).not.toHaveBeenCalled();
});

it("shows the Markdown source and carries an edit made there back to rich text", async () => {
  const onChange = vi.fn();
  render(<Harness initial="Be **clear**." onChange={onChange} />);
  await userEvent.click(screen.getByRole("tab", { name: "Markdown" }));
  const source = screen.getByRole("textbox", { name: "Goals Markdown" });
  expect(source).toHaveValue("Be **clear**.");

  await userEvent.clear(source);
  await userEvent.type(source, "### Plan");
  expect(onChange).toHaveBeenLastCalledWith("### Plan");

  await userEvent.click(screen.getByRole("tab", { name: "Rich text" }));
  const box = await screen.findByRole("textbox", { name: "Goals" });
  expect(box.querySelector("h3")).toHaveTextContent("Plan");
});

it("keeps a field the rich view cannot draw in Markdown", async () => {
  render(<Harness initial={"| a | b |\n| - | - |\n| 1 | 2 |"} />);
  expect(screen.getByRole("textbox", { name: "Goals Markdown" })).toBeInTheDocument();
  expect(screen.getByRole("tab", { name: "Rich text" })).toHaveAttribute("aria-disabled", "true");
  expect(screen.getByText(/rich text view cannot show/i)).toBeInTheDocument();
});
