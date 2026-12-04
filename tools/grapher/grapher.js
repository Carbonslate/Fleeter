const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { spawnSync } = require("node:child_process");
const { performance } = require("node:perf_hooks");

const logger = require("./logger");

const VERSION = "1.0.0";
const ROOT = path.resolve(__dirname, "../..");
const SRC = path.join(ROOT, "src");
const OUT = path.join(ROOT, "out");

const command = process.argv[2];
const args = process.argv.slice(3);

process.chdir(ROOT);

function run(executable, parameters = [], shell = false) {
  const result = spawnSync(executable, parameters, {
    cwd: ROOT,
    stdio: "inherit",
    shell,
  });

  if (result.error) {
    throw result.error;
  }

  if (result.status !== 0) {
    throw new Error(`${executable} failed with exit code ${result.status}`);
  }
}

function checkFile(file) {
  if (!fs.existsSync(file)) {
    throw new Error(`Required file missing: ${file}`);
  }

  logger.info(`Verified ${path.relative(ROOT, file)}.`);
}

function verify() {
  logger.info("Verifying host environment.");

  run(process.execPath, ["--version"]);
  run("yarn", ["--version"], true);
  run("git", ["--version"]);

  logger.info("Validating source tree.");

  checkFile(path.join(ROOT, "package.json"));
  checkFile(path.join(ROOT, "yarn.lock"));
  checkFile(path.join(SRC, "main.js"));
  checkFile(path.join(SRC, "AppUtilMainWindow.html"));

  logger.info("Validating JavaScript syntax.");

  run(process.execPath, ["--check", path.join(SRC, "main.js")]);

  logger.info("Validating Electron executable.");

  const electron = require("electron");

  checkFile(electron);
  run(electron, ["--version"]);

  logger.info("Environment verification completed.");
}

function configure() {
  logger.info("Detecting host configuration.");

  fs.mkdirSync(OUT, {
    recursive: true,
  });

  fs.mkdirSync(path.join(OUT, "Release"), {
    recursive: true,
  });

  const config = {
    grapherVersion: VERSION,
    platform: process.platform,
    architecture: process.arch,
    nodeVersion: process.version,
    electronVersion: require("electron/package.json").version,
    processor: os.cpus()[0]?.model,
    logicalProcessors: os.cpus().length,
    totalMemory: os.totalmem(),
  };

  logger.info(`Host platform: ${config.platform}.`);
  logger.info(`Target architecture: ${config.architecture}.`);
  logger.info(`Processor: ${config.processor}.`);

  fs.writeFileSync(
    path.join(OUT, "build-config.json"),
    JSON.stringify(config, null, 4),
  );

  logger.info("Generated out/build-config.json.");
}

function install() {
  logger.info("Initializing Fleet development environment.");

  logger.info("Checking Node.js runtime.");
  run(process.execPath, ["--version"]);

  logger.info("Checking dependency manager.");
  run("yarn", ["--version"], true);

  logger.info("Resolving project dependencies.");

  const lockfile = path.join(ROOT, "yarn.lock");

  if (fs.existsSync(lockfile)) {
    logger.info("Existing dependency lockfile detected.");

    run("yarn", ["install", "--frozen-lockfile"], true);
  } else {
    logger.info("Initializing dependency lockfile.");

    run("yarn", ["install"], true);
  }

  logger.info("Dependency installation completed.");

  verify();
  configure();

  logger.info("Fleet development environment initialized.");
}

function start() {
  checkFile(path.join(SRC, "main.js"));
  checkFile(path.join(SRC, "AppUtilMainWindow.html"));

  if (args.includes("--dev")) {
    logger.info("Initializing development session.");
    logger.info("Starting electronmon file watcher.");

    run("node_modules\\.bin\\electronmon.cmd", ["."], true);
  } else {
    logger.info("Launching Fleet browser process.");

    run(require("electron"), [ROOT]);
  }
}

async function build() {
  verify();

  logger.info("Initializing packaging process.");

  const { build, Platform } = require("electron-builder");

  const artifacts = await build({
    targets: Platform.WINDOWS.createTarget(),
  });

  for (const artifact of artifacts) {
    logger.info(`Generated artifact: ${artifact}`);
  }

  logger.info("Packaging completed.");
}

function clean() {
  logger.info("Removing generated output directory.");

  fs.rmSync(OUT, {
    recursive: true,
    force: true,
  });

  logger.info("Output directory removed.");
}

function help() {
  console.log(`
Carbonslate Grapher ${VERSION}

Usage: grapher <command> [options]

Commands:
  install       Install development dependencies
  verify        Verify development environment
  configure     Generate host configuration
  start         Launch Carbonslate Fleet
  start --dev   Launch development session
  build         Package Fleet
  clean         Remove generated output

Options:
  --version     Display Grapher version
  --help        Display available commands
`);
}

async function main() {
  const started = performance.now();

  switch (command) {
    case "install":
      install();
      break;

    case "verify":
      verify();
      break;

    case "configure":
      configure();
      break;

    case "start":
      start();
      break;

    case "build":
      await build();
      break;

    case "clean":
      clean();
      break;

    case "--version":
      console.log(VERSION);
      return;

    case "--help":
    case undefined:
      help();
      return;

    default:
      throw new Error(`Unrecognized command: ${command}`);
  }

  const elapsed = (performance.now() - started) / 1000;

  logger.info(`Operation completed in ${elapsed.toFixed(2)} seconds.`);
}

main().catch((error) => {
  logger.fatal(error.message);
  process.exitCode = 1;
});
