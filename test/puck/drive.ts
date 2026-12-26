import { expect, type Locator, type Page } from "@playwright/test";

async function drag(page: Page, from: Locator, to: Locator, at: "top" | "middle" | "bottom"): Promise<void> {
  const [start, end] = [await from.boundingBox(), await to.boundingBox()];
  if (start === null || end === null) throw new Error("What is dragged, or its target, is not shown.");
  const y = end.y + { top: 4, middle: end.height / 2, bottom: end.height - 4 }[at];
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(300);
  await page.mouse.move(start.x + start.width / 2 + 8, start.y + start.height / 2 + 8, { steps: 4 });
  await page.mouse.move(end.x + end.width / 2, y, { steps: 20 });
  await page.waitForTimeout(400);
  await page.mouse.up();
  await page.waitForTimeout(500);
}

// The overlay of Puck takes the clicks of the pointer.
const press = (block: Locator): Promise<void> => block.getByRole("button", { name: "More" }).evaluate((button) => (button as unknown as { click(): void }).click());

export async function drivePuck(page: Page, address: string): Promise<void> {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(`${message.text()} ${message.location().url}`);
  });
  await page.goto(address);
  const canvas = page.frameLocator("iframe");
  const loaves = canvas.getByRole("group", { name: "Loaves" });
  const buns = canvas.getByRole("group", { name: "Buns" });
  const card = canvas.locator("article");
  const undo = page.getByTitle("undo", { exact: true });
  await expect(canvas.locator("[data-c]")).toHaveCount(2);
  await expect(canvas.locator("[data-c]:not([data-enhanced])")).toHaveCount(0);

  const title = canvas.locator("h3 [data-h=title] [contenteditable]");
  await title.click();
  await expect(title).toHaveAttribute("contenteditable", /true|plaintext-only/);
  await title.click();
  await page.keyboard.press("End");
  await page.keyboard.type(" and ");
  await page.keyboard.type("oats");
  await page.keyboard.press("Home");
  await page.keyboard.type("Hot ");
  await expect(title).toHaveText("Hot Rye and oats");
  await expect(page.getByRole("textbox", { name: "title" })).toHaveValue("Hot Rye and oats");

  await page.getByRole("textbox", { name: "label" }).fill("Warm bread");
  await expect(card).toHaveAttribute("aria-label", "Warm bread");
  await expect(title).toHaveText("Hot Rye and oats");
  await expect(loaves.locator("output")).toHaveText("0");

  const order = () => canvas.locator("[data-puck-component]").evaluateAll((all) => all.map((one) => one.getAttribute("data-puck-component")));
  expect(await order()).toEqual(["card-1", "text-1", "stepper-1", "stepper-2"]);
  await drag(page, canvas.locator("[data-puck-component=stepper-2]"), canvas.locator("[data-puck-component=text-1]"), "top");
  expect(await order()).toEqual(["card-1", "stepper-2", "text-1", "stepper-1"]);
  await expect(card.getByRole("group", { name: "Buns" })).toHaveCount(1);
  await expect(canvas.locator("[data-c]:not([data-enhanced])")).toHaveCount(0);
  await press(buns);
  await undo.click();
  await expect.poll(order).toEqual(["card-1", "text-1", "stepper-1", "stepper-2"]);
  await expect(canvas.locator("[data-c]:not([data-enhanced])")).toHaveCount(0);

  await drag(page, page.locator("[data-puck-drawer-item]").filter({ hasText: "Text" }).first(), canvas.locator("[data-puck-component=stepper-1]"), "bottom");
  await expect(card.locator("p")).toHaveText(["Baked early", "Text"]);

  // An update that changes the HTML of a live block resets it, and no other.
  await press(loaves);
  await press(buns);
  await press(buns);
  await canvas.locator("[data-puck-component=stepper-1]").click({ position: { x: 300, y: 5 } });
  await page.getByRole("textbox", { name: "label" }).fill("Rolls");
  const rolls = canvas.getByRole("group", { name: "Rolls" });
  await expect(rolls.locator("output")).toHaveText("0");
  await expect(buns.locator("output")).toHaveText("2");
  await press(rolls);
  await expect(rolls.locator("output")).toHaveText("1");

  const removed = await rolls.elementHandle();
  await page.keyboard.press("Escape");
  await canvas.locator("[data-puck-component=stepper-1]").click({ position: { x: 300, y: 5 } });
  await canvas.getByTitle("Delete").click();
  await expect(rolls).toHaveCount(0);
  expect(await removed?.evaluate((block) => { block.querySelectorAll("button")[1]?.click(); return block.querySelector("output")?.textContent; })).toBe("1");
  await expect(title).toHaveText("Hot Rye and oats");
  expect(problems).toEqual([]);
}
