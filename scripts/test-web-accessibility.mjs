import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";

async function loadTsxAst(relativePath) {
  const sourcePath = new URL(relativePath, import.meta.url);
  const source = await readFile(sourcePath, "utf8");
  return ts.createSourceFile(sourcePath.pathname, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
}

function jsxElements(ast, tagName) {
  const matches = [];
  function visit(node) {
    if (
      (ts.isJsxElement(node) && node.openingElement.tagName.getText(ast) === tagName) ||
      (ts.isJsxSelfClosingElement(node) && node.tagName.getText(ast) === tagName)
    ) matches.push(node);
    ts.forEachChild(node, visit);
  }
  visit(ast);
  return matches;
}

function attributes(ast, element) {
  const opening = ts.isJsxElement(element) ? element.openingElement : element;
  return new Map(opening.attributes.properties
    .filter(ts.isJsxAttribute)
    .map((attribute) => [attribute.name.getText(ast), attribute.initializer]));
}

function stringAttribute(elementAttributes, name) {
  const initializer = elementAttributes.get(name);
  return initializer && ts.isStringLiteral(initializer) ? initializer.text : undefined;
}

function expressionAttribute(ast, elementAttributes, name) {
  const initializer = elementAttributes.get(name);
  return initializer && ts.isJsxExpression(initializer) && initializer.expression
    ? initializer.expression.getText(ast)
    : undefined;
}

test("admin search controls have accessible names and decorative icons are hidden", async () => {
  const ast = await loadTsxAst("../src/components/admin/SearchBar.tsx");
  const searchInput = jsxElements(ast, "input").find((element) => stringAttribute(attributes(ast, element), "type") === "text");
  assert.ok(searchInput, "search input exists");
  assert.equal(stringAttribute(attributes(ast, searchInput), "aria-label"), "Search employees and expenses");

  const clearButton = jsxElements(ast, "button").find((element) =>
    stringAttribute(attributes(ast, element), "className")?.includes("absolute right-3"),
  );
  assert.ok(clearButton, "conditional clear button exists");
  assert.equal(stringAttribute(attributes(ast, clearButton), "type"), "button");
  assert.equal(stringAttribute(attributes(ast, clearButton), "aria-label"), "Clear search");

  for (const iconName of ["Search", "X"]) {
    const icon = jsxElements(ast, iconName)[0];
    assert.ok(icon, `${iconName} icon exists`);
    assert.equal(stringAttribute(attributes(ast, icon), "aria-hidden"), "true");
  }
});

function visibleLabelText(label) {
  return label.children
    .filter(ts.isJsxText)
    .map((child) => child.text.trim())
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ");
}

test("webhook setup fields have visible labels associated by id", async () => {
  const ast = await loadTsxAst("../src/components/webhook-test/WebhookSetupCard.tsx");
  const inputs = jsxElements(ast, "input");
  const labels = jsxElements(ast, "label");

  for (const [id, expectedLabel] of [
    ["webhook-url", "Webhook URL"],
    ["webhook-secret", "Signing secret"],
  ]) {
    const input = inputs.find((element) => stringAttribute(attributes(ast, element), "id") === id);
    assert.ok(input, `${id} input exists`);
    const label = labels.find((element) => stringAttribute(attributes(ast, element), "htmlFor") === id);
    assert.ok(label, `${id} has a label associated by htmlFor`);
    assert.equal(visibleLabelText(label), expectedLabel);
  }
});

test("trigger-event employee name has a visible associated label", async () => {
  const ast = await loadTsxAst("../src/components/webhook-test/TriggerEventCard.tsx");
  const input = jsxElements(ast, "input").find((element) =>
    stringAttribute(attributes(ast, element), "id") === "trigger-employee-name",
  );
  assert.ok(input, "employee-name input exists");
  const label = jsxElements(ast, "label").find((element) =>
    stringAttribute(attributes(ast, element), "htmlFor") === "trigger-employee-name",
  );
  assert.ok(label, "employee-name input has a label associated by htmlFor");
  assert.equal(visibleLabelText(label), "Employee name");
});

test("compact theme chooser announces the action it performs", async () => {
  const ast = await loadTsxAst("../src/components/theme-toggle.tsx");
  const trigger = jsxElements(ast, "button").find((element) => attributes(ast, element).has("aria-expanded"));
  assert.ok(trigger, "theme chooser trigger exposes expanded state");
  const triggerAttributes = attributes(ast, trigger);
  assert.equal(stringAttribute(triggerAttributes, "aria-label"), "Choose color theme");
});

test("delivery filters have distinct accessible names", async () => {
  const ast = await loadTsxAst("../src/components/webhook-test/DeliveryPanel.tsx");
  const selectNames = jsxElements(ast, "select").map((element) =>
    stringAttribute(attributes(ast, element), "aria-label"),
  );
  assert.ok(selectNames.includes("Filter deliveries by webhook"));
  assert.ok(selectNames.includes("Filter deliveries by status"));
});

test("live-tracking search is named and employee panel controls expose disclosure state", async () => {
  const ast = await loadTsxAst("../src/components/maps/LiveTracking.tsx");
  const search = jsxElements(ast, "input").find((element) =>
    stringAttribute(attributes(ast, element), "placeholder") === "Search employees...",
  );
  assert.ok(search, "live-tracking employee search exists");
  assert.equal(stringAttribute(attributes(ast, search), "aria-label"), "Search employees");

  const panelId = "live-tracking-employees-panel";
  const panel = jsxElements(ast, "div").find((element) =>
    stringAttribute(attributes(ast, element), "id") === panelId,
  );
  assert.ok(panel, "employee list panel has a stable id");

  const buttons = jsxElements(ast, "button");
  const showEmployees = buttons.find((button) => ts.isJsxElement(button) && button.children.some(
    (child) => ts.isJsxText(child) && child.text.includes("Show Employees"),
  ));
  assert.ok(showEmployees, "closed-panel trigger exists");
  const showAttributes = attributes(ast, showEmployees);
  assert.equal(stringAttribute(showAttributes, "aria-controls"), panelId);
  assert.equal(expressionAttribute(ast, showAttributes, "aria-expanded"), "listOpen");

  const closePanel = buttons.find((button) =>
    stringAttribute(attributes(ast, button), "aria-label") === "Close panel",
  );
  assert.ok(closePanel, "open-panel close button exists");
  const closeAttributes = attributes(ast, closePanel);
  assert.equal(stringAttribute(closeAttributes, "aria-controls"), panelId);
  assert.equal(expressionAttribute(ast, closeAttributes, "aria-expanded"), "listOpen");
});

test("employee search and activity filters expose names and selected keyboard-button state", async () => {
  const ast = await loadTsxAst("../src/components/admin/EmployeeTable.tsx");
  const search = jsxElements(ast, "input").find((element) =>
    stringAttribute(attributes(ast, element), "placeholder") === "Search name or code…",
  );
  assert.ok(search, "employee search input exists");
  assert.equal(stringAttribute(attributes(ast, search), "aria-label"), "Search employees by name or code");

  const searchIcon = jsxElements(ast, "Search")[0];
  assert.ok(searchIcon, "search icon exists");
  assert.equal(stringAttribute(attributes(ast, searchIcon), "aria-hidden"), "true");

  const filterGroup = jsxElements(ast, "div").find((element) =>
    stringAttribute(attributes(ast, element), "role") === "group",
  );
  assert.ok(filterGroup, "activity filters are grouped");
  assert.equal(stringAttribute(attributes(ast, filterGroup), "aria-label"), "Filter employees by activity");

  const segmentButton = jsxElements(ast, "button").find((element) => attributes(ast, element).has("aria-pressed"));
  assert.ok(segmentButton, "segment filter uses a native button with pressed state");
  const segmentAttributes = attributes(ast, segmentButton);
  assert.equal(stringAttribute(segmentAttributes, "type"), "button");
  assert.equal(expressionAttribute(ast, segmentAttributes, "aria-pressed"), "segment === seg.value");
  assert.ok(
    ts.isJsxElement(segmentButton) && segmentButton.children.some(
      (child) => ts.isJsxExpression(child) && child.expression?.getText(ast) === "seg.label",
    ),
    "each segment button uses its visible segment label",
  );
});

test("employee rows provide a keyboard-operable link without duplicate row navigation", async () => {
  const ast = await loadTsxAst("../src/components/admin/EmployeeTable.tsx");
  const employeeLink = jsxElements(ast, "Link").find((element) =>
    stringAttribute(attributes(ast, element), "className")?.includes("focus-visible:ring-2"),
  );
  assert.ok(employeeLink, "employee name has a visibly focusable native Next link");

  const linkAttributes = attributes(ast, employeeLink);
  const href = linkAttributes.get("href");
  assert.ok(href && ts.isJsxExpression(href) && href.expression, "employee link destination is dynamic");
  assert.equal(href.expression.getText(ast), "`/admin/employees/${emp.id}`");

  const click = linkAttributes.get("onClick");
  assert.ok(click && ts.isJsxExpression(click) && click.expression, "employee link has a click handler");
  assert.match(click.expression.getText(ast), /event\.stopPropagation\(\)/);

  const clickableRow = jsxElements(ast, "tr").find((element) => attributes(ast, element).has("onClick"));
  assert.ok(clickableRow, "mouse row navigation remains available");
});

test("expense search and row review actions are named and keyboard-operable", async () => {
  const ast = await loadTsxAst("../src/components/admin/ExpenseTable.tsx");
  const search = jsxElements(ast, "input").find((element) =>
    stringAttribute(attributes(ast, element), "placeholder") === "Search employees awaiting review…",
  );
  assert.ok(search, "expense employee search exists");
  assert.equal(stringAttribute(attributes(ast, search), "aria-label"), "Search employees awaiting review");

  const searchIcon = jsxElements(ast, "Search")[0];
  assert.ok(searchIcon, "expense search icon exists");
  assert.equal(stringAttribute(attributes(ast, searchIcon), "aria-hidden"), "true");

  const reviewButton = jsxElements(ast, "button").find((element) => {
    const buttonAttributes = attributes(ast, element);
    const label = buttonAttributes.get("aria-label");
    return label && ts.isJsxExpression(label) && label.expression?.getText(ast)
      === "`Review expense claims for ${summary.employeeName}`";
  });
  assert.ok(reviewButton, "employee row has a specifically named review button");
  const reviewAttributes = attributes(ast, reviewButton);
  assert.equal(stringAttribute(reviewAttributes, "type"), "button");
  assert.equal(expressionAttribute(ast, reviewAttributes, "aria-pressed"), "selectedEmployeeId === summary.employeeId");
  const reviewClick = reviewAttributes.get("onClick");
  assert.ok(reviewClick && ts.isJsxExpression(reviewClick) && reviewClick.expression);
  assert.match(reviewClick.expression.getText(ast), /event\.stopPropagation\(\)/);
  assert.match(reviewClick.expression.getText(ast), /setSelectedEmployeeId\(summary\.employeeId\)/);
});

test("analytics metric buttons expose their group and selected state", async () => {
  const ast = await loadTsxAst("../src/app/(protected)/admin/analytics/page.tsx");
  const group = jsxElements(ast, "div").find((element) =>
    stringAttribute(attributes(ast, element), "aria-label") === "Analytics metric",
  );
  assert.ok(group, "analytics metric buttons have an accessible group name");
  assert.equal(stringAttribute(attributes(ast, group), "role"), "group");

  const metricButton = jsxElements(ast, "button").find((element) => attributes(ast, element).has("aria-pressed"));
  assert.ok(metricButton, "selected metric is exposed on a native button");
  const buttonAttributes = attributes(ast, metricButton);
  assert.equal(stringAttribute(buttonAttributes, "type"), "button");
  assert.equal(expressionAttribute(ast, buttonAttributes, "aria-pressed"), "option === metric");
});

test("admin and employee sidebars expose the active navigation page", async () => {
  for (const sidebarPath of [
    "../src/components/layout/AdminSidebar.tsx",
    "../src/components/layout/EmployeeSidebar.tsx",
  ]) {
    const ast = await loadTsxAst(sidebarPath);
    const navigationLink = jsxElements(ast, "Link").find((element) =>
      stringAttribute(attributes(ast, element), "href") === undefined
      && attributes(ast, element).has("onClick"),
    );
    assert.ok(navigationLink, `${sidebarPath} has a navigation link`);
    const linkAttributes = attributes(ast, navigationLink);
    assert.equal(expressionAttribute(ast, linkAttributes, "aria-current"), 'isActive ? "page" : undefined');
  }
});

test("API-key creation feedback is announced and per-key actions are uniquely named", async () => {
  const ast = await loadTsxAst("../src/app/(protected)/admin/api-keys/page.tsx");
  const status = jsxElements(ast, "p").find((element) =>
    stringAttribute(attributes(ast, element), "role") === "status",
  );
  assert.ok(status, "one-time key reveal has a status announcement");
  assert.equal(stringAttribute(attributes(ast, status), "aria-live"), "polite");
  assert.equal(stringAttribute(attributes(ast, status), "aria-atomic"), "true");
  assert.ok(
    ts.isJsxElement(status) && status.children.some(
      (child) => ts.isJsxExpression(child)
        && child.expression?.getText(ast) === 'revealedKey ? "API key created." : ""',
    ),
    "status region exists before key creation and changes when the key is created",
  );

  const buttons = jsxElements(ast, "button");
  const toggleButton = buttons.find((element) => {
    const label = attributes(ast, element).get("aria-label");
    return label && ts.isJsxExpression(label) && label.expression?.getText(ast)
      === "row.active ? `Disable API key ${row.name}` : `Enable API key ${row.name}`";
  });
  assert.ok(toggleButton, "enable/disable action announces both its operation and API-key name");

  const deleteButton = buttons.find((element) => {
    const label = attributes(ast, element).get("aria-label");
    return label && ts.isJsxExpression(label) && label.expression?.getText(ast)
      === "`Delete API key ${row.name}`";
  });
  assert.ok(deleteButton, "delete action announces the API-key name");
});
