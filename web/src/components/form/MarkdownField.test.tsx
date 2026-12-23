import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { MarkdownField } from "./MarkdownField";

function Harness() {
  const methods = useForm({ defaultValues: { slots: { goals: "# Hello" } } });
  const goals = useWatch({ control: methods.control, name: "slots.goals" });
  return (
    <FormProvider {...methods}>
      <MarkdownField name="slots.goals" label="Goals" />
      <output>{goals}</output>
    </FormProvider>
  );
}

it("writes the Markdown source into the form", async () => {
  render(<Harness />);
  // A top-level heading is outside what the rich view draws, so this field
  // opens on its source.
  const source = screen.getByRole("textbox", { name: "Goals Markdown" });
  expect(source).toHaveValue("# Hello");
  await userEvent.clear(source);
  await userEvent.type(source, "Be clear.");
  expect(screen.getByRole("status")).toHaveTextContent("Be clear.");
  // Now that the heading is gone, rich text is on offer again.
  expect(screen.getByRole("tab", { name: "Rich text" })).not.toHaveAttribute("aria-disabled", "true");
});
