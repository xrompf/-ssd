import test from "node:test";
import assert from "node:assert/strict";
import { paletteFromPixels } from "../scripts/button/palette.mjs";
import { clock, isLight } from "../src/x8r/lib/hooks";
import { dedupeBadges, mergeDiscordProfiles, parseDiscordFlags, parseDstnProfile, parseJapiUser } from "../src/x8r/lib/discord";
import { selectGithubRepos } from "../src/x8r/lib/github";
import { parseRpcActivities, resolveRpcAssetUrl } from "../src/x8r/lib/rpc";
import { extractDocHeadings, normalizeRoute, searchDocs } from "../src/app/mornye-nav";
import { palette } from "../src/render/palette";

test("paletteFromPixels extracts dominant and secondary tones inside circular avatar mask", () => {
  const size = 4;
  const px = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const bright = x >= 2 && y === 2;
      px[i] = bright ? 240 : 16;
      px[i + 1] = bright ? 200 : 16;
      px[i + 2] = bright ? 220 : 24;
      px[i + 3] = 255;
    }
  }
  const [dom, other] = paletteFromPixels(px, size);
  assert.match(dom, /^#[0-9a-f]{6}$/);
  assert.match(other, /^#[0-9a-f]{6}$/);
  assert.notEqual(dom, other);
});

test("isLight and clock helpers format cleanly", () => {
  assert.equal(isLight("#ffffff"), true);
  assert.equal(isLight("#08080b"), false);
  assert.equal(clock(125_000), "2:05");
  assert.equal(clock(3665_000), "1:01:05");
});

test("normalizeRoute only preserves Home and Docs routes (no downloads/partners)", () => {
  assert.equal(normalizeRoute("/"), "/");
  assert.equal(normalizeRoute("/docs"), "/docs");
  assert.equal(normalizeRoute("/docs/"), "/docs");
  assert.equal(normalizeRoute("/downloads"), "/");
  assert.equal(normalizeRoute("/partners"), "/");
});

test("extractDocHeadings and searchDocs parse and filter documentation sections", () => {
  const sample = `
    <h2 id="intro">Introduction<a class="anchor" href="#intro">#</a></h2>
    <h3 id="http-api">HTTP &amp; API<a class="anchor" href="#http-api">#</a></h3>
  `;
  const headings = extractDocHeadings(sample);
  assert.equal(headings.length, 2);
  assert.equal(headings[0].title, "Introduction");
  assert.equal(headings[1].title, "HTTP & API");
  assert.equal(searchDocs(headings, "http").length, 1);
  assert.equal(searchDocs(headings, "http")[0].id, "http-api");
});

test("Material 3 palette generates light and dark tokens", () => {
  const light = palette("#FF5CA8", "expressive", false);
  const dark = palette("#FF5CA8", "expressive", true);
  assert.match(light.primary, /^#[0-9a-f]{6}$/i);
  assert.match(dark.surface, /^#[0-9a-f]{6}$/i);
  assert.notEqual(light.surface, dark.surface);
});

test("Discord parser extracts flag badges, guild tag, banner color, and bio", () => {
  const flags = parseDiscordFlags((1 << 6) | (1 << 22));
  assert.deepEqual(flags.map((b) => b.label), ["HypeSquad Bravery", "Active Developer"]);

  const japi = parseJapiUser("1044645799746883615", {
    data: {
      id: "1044645799746883615",
      username: "dev.xrompf",
      global_name: "ryan",
      avatar: "e62e38631bc5bfc6f8f6ee3141859156",
      public_flags: 64,
      banner_color: "#5be1bf",
      primary_guild: {
        identity_guild_id: "1104992464315629658",
        identity_enabled: true,
        tag: "FCB",
        badge: "c81c0d71277ea1ca4a98b9050838c7ca",
      },
    },
  });
  assert.equal(japi?.username, "dev.xrompf");
  assert.equal(japi?.displayName, "ryan");
  assert.equal(japi?.tag?.text, "FCB");
  assert.equal(japi?.badges[0].label, "HypeSquad Bravery");

  const dstn = parseDstnProfile("1044645799746883615", {
    user: { id: "1044645799746883615", username: "dev.xrompf", public_flags: 64 },
    user_profile: { bio: "custom discord bio", pronouns: "he/him" },
    badges: [{ description: "HypeSquad Bravery", icon: "8a88d63823d8a71cd5e390baa45efa02" }, { description: "Subscriber since 2023", icon: "nitro" }],
  });

  const merged = mergeDiscordProfiles(dstn, japi);
  assert.equal(merged?.bio, "custom discord bio");
  assert.equal(merged?.pronouns, "he/him");
  assert.equal(merged?.badges.length, 2);
  assert.equal(dedupeBadges(japi?.badges, dstn?.badges).length, 2);
});

test("selectGithubRepos sorts non-fork repos and separates featured cards", () => {
  const { featured, rest } = selectGithubRepos(
    [
      { name: "xrompf", html_url: "https://github.com/xrompf/xrompf", description: "profile", language: "HTML", stargazers_count: 4, fork: false, pushed_at: "2026-11-01" },
      { name: "PastPaperGenie", html_url: "https://github.com/xrompf/PastPaperGenie", description: null, language: "HTML", stargazers_count: 7, fork: false, pushed_at: "2026-10-01" },
      { name: "caelestia-infinite-desktop", html_url: "https://github.com/xrompf/caelestia-infinite-desktop", description: "hyprland port", language: "Python", stargazers_count: 4, fork: false, pushed_at: "2026-09-01" },
      { name: "register", html_url: "https://github.com/xrompf/register", description: "fork", language: "JavaScript", stargazers_count: 0, fork: true, pushed_at: "2026-11-10" },
    ],
    "xrompf",
  );
  assert.deepEqual(featured.map((r) => r.name), ["PastPaperGenie", "caelestia-infinite-desktop"]);
  assert.deepEqual(rest.map((r) => r.name), ["xrompf", "register"]);
});

test("parseRpcActivities resolves asset URLs and excludes custom status / duplicate Spotify", () => {
  assert.equal(
    resolveRpcAssetUrl("mp:external/abc123/https/example.com/icon.png"),
    "https://media.discordapp.net/external/abc123/https/example.com/icon.png",
  );
  assert.equal(
    resolveRpcAssetUrl("vscode", "383226320970055681"),
    "https://cdn.discordapp.com/app-assets/383226320970055681/vscode.png",
  );

  const list = parseRpcActivities(
    [
      { type: 4, name: "Custom Status", state: "chilling" },
      { id: "spotify:1", type: 2, name: "Spotify", details: "Song", state: "Artist" },
      {
        type: 0,
        name: "Visual Studio Code",
        application_id: "383226320970055681",
        details: "Editing Activity.tsx",
        state: "Workspace: xrompf",
        timestamps: { start: 1000 },
        assets: { large_image: "ts", small_image: "vscode-big" },
        buttons: ["View Repo"],
      },
    ],
    true,
  );

  assert.equal(list.length, 1);
  assert.equal(list[0].kind, "playing");
  assert.equal(list[0].name, "Visual Studio Code");
  assert.equal(list[0].largeImage, "https://cdn.discordapp.com/app-assets/383226320970055681/ts.png");
  assert.deepEqual(list[0].buttons, ["View Repo"]);
});
