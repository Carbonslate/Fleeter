const fs = require("node:fs");
const path = require("node:path");
const { app } = require("electron");

const DEFAULT_STYLESHEET = `/* Carbonslate Fleet User Stylesheet */

TitleBar {
    background: #ffffff;
    symbol-color: #202124;
    height: 40px;
}

Toolbar {
    background: #ffffff;
    border-color: #dedede;
}

AddressBar {
    background: #f0f2f5;
    color: #202124;
    border-radius: 18px;
}

Appearance {
    background: #ffffff;
    color: #202124;
    accent-color: #1a73e8;
}
`;

const SCHEMA = {
  TitleBar: {
    background: ["background", "color"],
    "symbol-color": ["symbolColor", "color"],
    height: ["height", "dimension", 30, 80],
  },

  Toolbar: {
    background: ["background", "color"],
    "border-color": ["borderColor", "color"],
  },

  AddressBar: {
    background: ["background", "color"],
    color: ["color", "color"],
    "border-radius": ["borderRadius", "dimension", 0, 40],
  },

  Appearance: {
    background: ["background", "color"],
    color: ["color", "color"],
    "accent-color": ["accentColor", "color"],
  },
};

function getPath() {
  return path.join(app.getPath("userData"), "userDefinedStyles.css");
}

function initialize() {
  const file = getPath();

  fs.mkdirSync(path.dirname(file), {
    recursive: true,
  });

  if (!fs.existsSync(file)) {
    fs.writeFileSync(file, DEFAULT_STYLESHEET, {
      encoding: "utf8",
      flag: "wx",
    });
  }
}

function read() {
  initialize();

  return fs.readFileSync(getPath(), "utf8");
}

function parseValue(value, rule, property) {
  const [, type, min, max] = rule;

  if (type === "color") {
    if (!/^#[0-9a-fA-F]{6}$/.test(value)) {
      throw new Error(`${property}: expected a #RRGGBB color.`);
    }

    return value;
  }

  if (type === "dimension") {
    if (!/^\d+px$/.test(value)) {
      throw new Error(`${property}: expected a pixel value.`);
    }

    const number = Number(value.slice(0, -2));

    if (number < min || number > max) {
      throw new Error(`${property}: must be between ${min}px and ${max}px.`);
    }

    return number;
  }

  throw new Error(`Unsupported property type: ${type}`);
}

function parse(source) {
  if (typeof source !== "string" || Buffer.byteLength(source, "utf8") > 65536) {
    throw new Error("Invalid stylesheet size.");
  }

  const css = source.replace(/\/\*[\s\S]*?\*\//g, "").trim();

  const result = {};
  const seen = new Set();

  const blockPattern = /\s*([A-Za-z][A-Za-z0-9]*)\s*\{([^{}]*)\}\s*/y;

  let position = 0;

  while (position < css.length) {
    blockPattern.lastIndex = position;

    const match = blockPattern.exec(css);

    if (!match) {
      throw new Error(
        `Invalid stylesheet syntax near character ${position + 1}.`,
      );
    }

    const [, selector, body] = match;

    if (!Object.hasOwn(SCHEMA, selector)) {
      throw new Error(`Unknown selector: ${selector}`);
    }

    if (seen.has(selector)) {
      throw new Error(`Duplicate selector: ${selector}`);
    }

    seen.add(selector);

    const schema = SCHEMA[selector];
    const properties = {};
    const usedProperties = new Set();

    for (const declaration of body.split(";")) {
      const text = declaration.trim();

      if (!text) continue;

      const propertyMatch = text.match(/^([a-z-]+)\s*:\s*(.+)$/);

      if (!propertyMatch) {
        throw new Error(`Invalid declaration in ${selector}: ${text}`);
      }

      const [, property, rawValue] = propertyMatch;

      if (!Object.hasOwn(schema, property)) {
        throw new Error(`Unknown property: ${selector}.${property}`);
      }

      if (usedProperties.has(property)) {
        throw new Error(`Duplicate property: ${selector}.${property}`);
      }

      usedProperties.add(property);

      const rule = schema[property];

      properties[rule[0]] = parseValue(
        rawValue.trim(),
        rule,
        `${selector}.${property}`,
      );
    }

    for (const property of Object.keys(schema)) {
      if (!usedProperties.has(property)) {
        throw new Error(`Missing property: ${selector}.${property}`);
      }
    }

    const key = selector[0].toLowerCase() + selector.slice(1);

    result[key] = properties;

    position = blockPattern.lastIndex;
  }

  for (const selector of Object.keys(SCHEMA)) {
    if (!seen.has(selector)) {
      throw new Error(`Missing selector: ${selector}`);
    }
  }

  return result;
}

function resolve(config) {
  return {
    titleBar: {
      color: config.titleBar.background,
      symbolColor: config.titleBar.symbolColor,
      height: config.titleBar.height,
    },

    css: {
      "--titlebar-background": config.titleBar.background,

      "--titlebar-height": `${config.titleBar.height}px`,

      "--toolbar-background": config.toolbar.background,

      "--toolbar-border": config.toolbar.borderColor,

      "--address-background": config.addressBar.background,

      "--address-text": config.addressBar.color,

      "--address-radius": `${config.addressBar.borderRadius}px`,

      "--background": config.appearance.background,

      "--text-color": config.appearance.color,

      "--accent-color": config.appearance.accentColor,
    },
  };
}

function load() {
  return resolve(parse(read()));
}

function getDefault() {
  return resolve(parse(DEFAULT_STYLESHEET));
}

function save(source) {
  const config = parse(source);
  const theme = resolve(config);

  initialize();

  const file = getPath();
  const temporaryFile = file + ".tmp";

  try {
    fs.writeFileSync(temporaryFile, source, "utf8");

    fs.renameSync(temporaryFile, file);
  } finally {
    fs.rmSync(temporaryFile, {
      force: true,
    });
  }

  return theme;
}
function getDefaultSource() {
  return DEFAULT_STYLESHEET;
}
module.exports = {
  initialize,
  getPath,
  read,
  parse,
  resolve,
  load,
  save,
  getDefault,
  getDefaultSource,
};
