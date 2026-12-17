const { withMainActivity } = require("@expo/config-plugins");
const marker =
  "// Foltz: preserve text sharing before the React bridge starts.";
function patchGarminShareLaunch(contents) {
  if (contents.includes(marker)) return contents;
  if (!contents.includes("import android.content.Intent"))
    contents = contents.replace(
      /(package [^\n]+\n)/,
      "$1\nimport android.content.Intent\n",
    );
  const onCreate = /override fun onCreate\(savedInstanceState: Bundle\?\) \{/;
  if (!onCreate.test(contents))
    throw new Error("MainActivity onCreate not found for Garmin sharing");
  contents = contents.replace(
    onCreate,
    (match) => `${match}\n    preserveGarminShareIntent(intent)`,
  );
  const onNew = /override fun onNewIntent\(intent: Intent\) \{/;
  if (onNew.test(contents))
    contents = contents.replace(
      onNew,
      (match) => `${match}\n    preserveGarminShareIntent(intent)`,
    );
  else
    contents = contents.replace(
      /\}\s*$/,
      `  override fun onNewIntent(intent: Intent) {\n    preserveGarminShareIntent(intent)\n    super.onNewIntent(intent)\n    setIntent(intent)\n  }\n}\n`,
    );
  const helper = `\n  ${marker}\n  private fun preserveGarminShareIntent(incoming: Intent?) {\n    if (incoming == null || incoming.action != Intent.ACTION_SEND || incoming.type?.startsWith("text/") != true) return\n    val sharedText = incoming.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()\n    if (sharedText.isNullOrBlank()) return\n    incoming.putExtra(Intent.EXTRA_TEXT, sharedText)\n    expo.modules.shareintent.ExpoShareIntentSingleton.intent = incoming\n    expo.modules.shareintent.ExpoShareIntentSingleton.isPending = true\n  }\n`;
  return contents.replace(/\}\s*$/, helper + "}\n");
}
module.exports = (config) =>
  withMainActivity(config, (mod) => {
    mod.modResults.contents = patchGarminShareLaunch(mod.modResults.contents);
    return mod;
  });
module.exports.patchGarminShareLaunch = patchGarminShareLaunch;
