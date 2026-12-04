const path = require("node:path");

function timestamp() {
  const now = new Date();

  const pad = (value, length = 2) => String(value).padStart(length, "0");

  return (
    pad(now.getMonth() + 1) +
    pad(now.getDate()) +
    "/" +
    pad(now.getHours()) +
    pad(now.getMinutes()) +
    pad(now.getSeconds()) +
    "." +
    pad(now.getMilliseconds(), 3)
  );
}

function log(level, message) {
  const stack = new Error().stack.split("\n");
  const caller = stack[3] || "";

  const match = caller.match(/([^\\/():]+):(\d+):(\d+)\)?$/);

  const file = match ? path.basename(match[1]) : "unknown";

  const line = match ? match[2] : "0";

  const output = `[${process.pid}:${timestamp()}:${level}:${file}(${line})] ${message}`;

  if (level === "ERROR" || level === "FATAL") {
    console.error(output);
  } else if (level === "WARNING") {
    console.warn(output);
  } else {
    console.log(output);
  }
}

module.exports = {
  info: (message) => log("INFO", message),
  warning: (message) => log("WARNING", message),
  error: (message) => log("ERROR", message),
  fatal: (message) => log("FATAL", message),
};
