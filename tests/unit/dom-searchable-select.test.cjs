const test = require("node:test");
const assert = require("node:assert/strict");
const { loadDom } = require("./helpers/load-dom.cjs");
const elements = (tree) =>
  Array.isArray(tree)
    ? tree.flatMap(elements)
    : tree && typeof tree === "object"
      ? [tree, ...elements(tree.props?.children)]
      : [];

function fixture() {
  const state = [],
    chosen = [];
  let cursor = 0;
  const { SearchableSelect } = loadDom({
    react: {
      useId: () => "type",
      useEffect() {},
      useState: (initial) => {
        const index = cursor++;
        if (!(index in state)) state[index] = initial;
        return [
          state[index],
          (value) => {
            state[index] =
              typeof value === "function" ? value(state[index]) : value;
          },
        ];
      },
    },
  })("components/searchable-select.tsx");
  const props = {
    label: "Product type",
    value: "shirt",
    onChange: (value) => {
      chosen.push(value);
      props.value = value;
    },
    inputClass: "input",
    options: [
      { value: "", label: "Choose product type" },
      { value: "shirt", label: "Shirt" },
      { value: "pants", label: "Cargo Pants" },
      { value: "other", label: "Other – Add product type", pinned: true },
    ],
  };
  const render = () => {
    cursor = 0;
    return elements(SearchableSelect(props));
  };
  const input = () => render().find((node) => node.type === "input");
  const key = (name) =>
    input().props.onKeyDown({ key: name, preventDefault() {} });
  return { render, input, key, chosen, props };
}

test("search filtering retains the pinned Other option, labels and selected values without a request", () => {
  const app = fixture();
  assert.equal(app.input().props.value, "Shirt");
  assert.equal(app.input().props.role, "combobox");
  app.input().props.onFocus();
  app.input().props.onChange({ target: { value: "cArGo" } });
  const options = app.render().filter((node) => node.props.role === "option");
  assert.equal(options.length, 2);
  assert.equal(options.at(-1).props.children, "Other – Add product type");
  assert.ok(app.input().props["aria-controls"]);
  assert.ok(app.input().props["aria-activedescendant"]);
  app.key("Enter");
  assert.deepEqual(app.chosen, ["pants"]);
  assert.equal(app.input().props.value, "Cargo Pants");
  assert.equal(app.input().props["aria-expanded"], false);
});

test("keyboard navigation, unmatched text, escape, blur and disabled state preserve selection semantics", () => {
  const app = fixture();
  app.key("ArrowDown");
  app.key("End");
  app.key("Enter");
  assert.deepEqual(app.chosen, ["other"]);
  app.input().props.onFocus();
  app.input().props.onChange({ target: { value: "Missing Type" } });
  app.key("Escape");
  assert.deepEqual(app.chosen, ["other"]);
  assert.equal(app.input().props.value, "Other – Add product type");
  app.input().props.onFocus();
  app.render()[0].props.onBlur({
    currentTarget: { contains: () => false },
    relatedTarget: null,
  });
  assert.equal(app.input().props["aria-expanded"], false);
  app.props.disabled = true;
  assert.equal(app.input().props.disabled, true);
  assert.equal(
    app.render().some((node) => node.props.role === "listbox"),
    false,
  );
});
