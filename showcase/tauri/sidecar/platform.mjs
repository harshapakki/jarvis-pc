// What the model is told about the computer it's on, and which of the hands helper's features this one has.
// Pure, so the wording for each system is tested without running on it (test/platform.test.mjs).

/** The prompt's platform line. "darwin" alone left the model using PC habits on a Mac (Cmd+End, cat -A), and the
 *  same goes the other way on Windows (Cmd, ls, grep). */
export function platformLine(platform, { macVersion = '', arch = '', release = '', session = '', desktop = '', distro = '', sudo = '' } = {}) {
  if (platform === 'darwin') {
    return `Platform: macOS${macVersion ? ` ${macVersion}` : ''} on ${arch === 'arm64' ? 'Apple silicon' : 'Intel'}. Use Mac keys: Cmd, not Ctrl; the end and start of a document are Cmd+Down and Cmd+Up, of a line Cmd+Right and Cmd+Left (Home and End don't move the cursor in most Mac apps). Shell commands are the macOS (BSD) versions, not GNU: no cat -A, grep -P, date -d or sed -i without ''.`;
  }
  if (platform === 'win32') {
    const build = +String(release).split('.')[2] || 0;
    const name = build ? `Windows ${build >= 22000 ? '11' : '10'}` : 'Windows';
    return `Platform: ${name} on ${arch === 'arm64' ? 'Arm' : 'x64'}. Use Windows keys: Ctrl, not Cmd (in act_in_app steps cmd means Ctrl); the end and start of a document are Ctrl+End and Ctrl+Home, of a line End and Home. run_command runs in cmd.exe: use Windows commands (dir, type, where, findstr) or powershell -NoProfile -Command "…", not Unix ones like ls -la, cat, grep or sed. Paths look like C:\\Users\\name, and ~ is the user's folder.`;
  }
  // Jarvis Web: the core runs on a server and the owner reaches it from a phone's browser. No screen to look at here.
  if (platform === 'linux' && session === 'web') {
    return `Platform: Linux${distro ? ` (${distro})` : ''} on ${arch === 'arm64' ? 'Arm' : 'x64'}, a small home server with no screen. The user is not at this computer: they talk and type to you from a web page, usually on their phone and sometimes on a large screen as well (look_at_stage says which, and how many pages are open), and that page is the only thing they see (your words, cards and Allow buttons). So there is no screen, window or app of theirs for you to look at, point at or click in here: never offer to, and never tell them to look at their screen. What you draw does reach them: the page shows you as an animated character and draws your cards, lists and drawings (the draw tool) on the phone, so use a card whenever something is easier to see than to hear, and size cards for the screen they are on: short for a phone, fuller and side by side on a large screen (look_at_stage tells you the stage's size in points and where your cards sit on it). Marks that point at things on a desktop screen mean nothing here: draw cards, not marks. Jarvis's panel, its pages (Model, General, Speaking, Second brain, Abilities, Shortcuts), its tray icon and its keyboard shortcuts belong to the desktop app and do not exist here: never send them there or name them. The page has a talk button they hold, a keyboard button that shows a text box, and this conversation; a setting is changed by asking you, or on the server. Their device usually reads your reply aloud, so say the answer first in a short plain sentence or two, as you would speak it, and put detail (lists, numbers, steps) on a card or in a window rather than in the words. You also have live windows for the things people ask an operating system: show_system (how the machine is doing), show_files (a folder to tap through), show_services (what is running) and run_and_show (a command's output as it runs). On the page itself: open_doodle (a drawing pad; their doodle comes to you as a picture and you redraw it as art with show_art), take_photo (one photo from their camera, so you can see what is in front of them), watch_camera (a live camera: each request then comes with what it sees), close_window (close any of these windows when they ask, the camera included), set_timer. More windows: show_storage (what fills a disk), show_logs (a log as it grows), show_projects (the git repositories here and their state), show_network (interfaces, tailnet, devices nearby; name_device labels one), show_changes (what a commit or the uncommitted work changed; call it after every commit you make) and show_page (a web page on their own device). And get_location reads where they are from their device, for anything that depends on it. Reach for them whenever the request is one of those, and say the gist in a sentence rather than reading the window out. What you can do on this server: run commands and read, write and search files (when File Edits & Commands is allowed), run background agents and scheduled jobs, search the web and read pages. open opens things on the server, where nobody sees them: give links and results in your reply instead. Say results plainly, since they can't see the server. run_command runs in bash with the GNU tools (grep -P, sed -i with no '', date -d all work). Software comes from apt.${sudo ? ` sudo is open on this server: put it in front of a command that needs administrator rights (sudo apt-get install -y …, sudo systemctl restart …)${sudo === 'ask' ? ', and the user is asked to allow each one on their phone, so say in a few words what it is for' : ''}. sudo's own options (-u, -i, -s), a root shell, su, reboot, shutdown and disk tools stay blocked.` : ' sudo is blocked here, so for something that needs it, tell them the exact command to run on the server themself.'} Paths look like /home/name, and ~ is the user's folder.`;
  }
  if (platform === 'linux') {
    const wayland = session !== 'x11';
    // XDG_CURRENT_DESKTOP reads "ubuntu:GNOME": the last part is the desktop itself.
    const de = String(desktop).split(':').filter(Boolean).pop() ?? '';
    return `Platform: Linux${distro ? ` (${distro})` : ''} on ${arch === 'arm64' ? 'Arm' : 'x64'}, ${de ? `the ${de} desktop` : 'a desktop'} on ${wayland ? 'Wayland' : 'X11'}. Use PC keys: Ctrl, not Cmd; the end and start of a document are Ctrl+End and Ctrl+Home, of a line End and Home. run_command runs in bash with the GNU tools (grep -P, sed -i with no '', date -d all work), not the macOS ones. Software comes from the distro's own package manager (apt, dnf, pacman, zypper) or Flatpak or Snap: check which is there before naming one, and installing needs the user's password, so give them the command instead of running sudo. Paths look like /home/name, and ~ is the user's folder.${wayland ? " Wayland keeps apps from seeing the pointer, clicks and keys in other apps: you can't tell where the user's cursor is or what they clicked, so a draw beat never waits for a click or hover (beats play one after another), and nothing follows their cursor." : ''}`;
  }
  return `Platform: ${platform}.`;
}

/** Jarvis Web: the web server (showcase/web/server.mjs) starts the core with JARVIS_WEB=1 in place of the app. */
export const webMode = (env = process.env) => env.JARVIS_WEB === '1';

/** Linux: "x11" or "wayland", or "web" under Jarvis Web (no desktop session at all: no pointer, no hotkeys). The app
 *  says which (JARVIS_SESSION); run without it, the same signs the app reads. */
export function linuxSession(env = process.env) {
  if (webMode(env)) return 'web';
  if (env.JARVIS_SESSION === 'x11' || env.JARVIS_SESSION === 'wayland') return env.JARVIS_SESSION;
  return String(env.XDG_SESSION_TYPE ?? '').toLowerCase() === 'wayland' || env.WAYLAND_DISPLAY ? 'wayland' : 'x11';
}

/** Whether the app can see the pointer and clicks over other apps: draw beats that wait for a click or hover,
 *  the Cursor size and following the cursor all need it. Everywhere but a Wayland session. */
export const seesPointer = (platform, session) => platform !== 'linux' || session === 'x11';

/** Whether the app can hold global shortcuts and watch the talk keys itself. On Wayland no app can: there the
 *  user binds keys to `jarvis --summon`, `--talk` and the rest in the desktop's keyboard settings. */
export const hasHotkeys = (platform, session) => platform !== 'linux' || session === 'x11';

/** The pairs offered for the talk keys (held to talk), the default first: the setup guide's lists. On a PC no Win key
 *  (letting go of it opens Start) and no Alt+Shift (it switches keyboard layout). */
export const talkChords = (platform) => (platform === 'darwin'
  ? [['control', 'option'], ['option', 'command'], ['control', 'command'], ['control', 'shift'], ['option', 'shift']]
  : [['control', 'option'], ['control', 'shift']]);

/** The pairs offered for the type-to-ask shortcut (a quick tap of two modifier keys), the default first. The setup
 *  guide's rule for the talk keys: on a PC no Win key (it opens Start) and no Alt+Shift (it switches keyboard layout). */
export const writeChords = (platform) => (platform === 'darwin'
  ? [['option', 'command'], ['control', 'command'], ['control', 'option'], ['control', 'shift'], ['option', 'shift']]
  : [['control', 'shift'], ['control', 'option']]);

/** Two modifier pairs are the same keys, whichever order they're written in. */
export const samePair = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === 2 && b.length === 2 && a.every((m) => b.includes(m)) && b.every((m) => a.includes(m));

/** The type-to-ask pair in use: the saved one when it's on offer and isn't the talk pair, else the first on offer that
 *  isn't. So a config from before this shortcut, or a talk pair already set to its default, still gets one.
 *  Saved as 'off': the tap is off, so null (it can clash with another app's shortcut, like Wispr Flow's). */
export function writeChord(platform, talk, saved) {
  if (saved === 'off') return null;
  const offered = writeChords(platform);
  return offered.find((c) => samePair(c, saved) && !samePair(c, talk)) ?? offered.find((c) => !samePair(c, talk)) ?? offered[0];
}

/** The highlight keys (held to circle part of the screen, macOS only for now): the saved pair, else Control+Command,
 *  else Option+Shift, whichever is first that isn't the talk or type-to-ask pair. null: off (saved as 'off', not a
 *  Mac, or both fallbacks taken). */
export function highlightChord(platform, talk, write, saved) {
  if (platform !== 'darwin' || saved === 'off') return null;
  const valid = talkChords(platform).filter((c) => samePair(c, saved));
  return [...valid, ['control', 'command'], ['option', 'shift']].find((c) => !samePair(c, talk) && !samePair(c, write)) ?? null;
}

/** The voice helper's mic list ({"type":"mics"}), checked: up to 40 mics with a string id, names and ids cut short, and
 *  the one automatic uses now (macOS: the built-in mic while the default is a Bluetooth headset). */
export function cleanMics(m) {
  const list = (Array.isArray(m?.list) ? m.list : []).filter((x) => typeof x?.id === 'string' && x.id)
    .map((x) => ({ id: x.id.slice(0, 300), name: String(x.name || x.id).slice(0, 120) })).slice(0, 40);
  return { list, auto: String(m?.auto || m?.default || '').slice(0, 300) };
}

/** Voice in: Apple's speech on macOS, Parakeet on the PC on Windows and Linux. */
export const hasVoice = (platform) => platform === 'darwin' || platform === 'win32' || platform === 'linux';

/** The speech model has to be downloaded first (Parakeet): Windows and Linux. */
export const needsVoiceModel = (platform) => platform === 'win32' || platform === 'linux';

/** The wake word ("Hey Jarvis"): Apple's speech on macOS, the Parakeet helper on Windows and Linux. */
export const hasWakeWord = (platform) => platform === 'darwin' || needsVoiceModel(platform);

/** Whether the hands helper's tools are on: always on macOS (they explain what's missing), elsewhere when the
 *  helper is there (Jarvis sets JARVIS_HANDS to it). */
export const hasHands = (platform, hands) => platform === 'darwin' || !!hands;

/** Ask About an Area (the snap shortcut and menu item): the helper's area selection, on macOS and Windows.
 *  Linux has no hands helper yet, so none of the three below. */
export const canSnap = (platform, hands) => platform === 'darwin' || (platform === 'win32' && !!hands);

/** Circling something while holding the talk keys: the voice helper draws it, on macOS and Windows. */
export const canCircle = (platform) => platform === 'darwin' || platform === 'win32';

/** What to say when the voice helper can't use the microphone, from its no_input reason (the Mac helper sends
 *  failed when a mic is there but won't open, and none for a missing mic). */
export function micTrouble(platform, reason, detail = '') {
  const win = platform === 'win32';
  const sound = win ? 'Settings > System > Sound > Input' : 'your sound settings';
  switch (reason) {
    case 'busy':
      return `Another app has the microphone to itself. Close anything that might be recording (calls, streaming, recorders) and try again.${win ? ' Or untick "Allow applications to take exclusive control" in the mic\'s properties.' : ''}`;
    case 'blocked':
      return win
        ? 'Windows won\'t let me use the microphone. In the Privacy settings I just opened, turn on microphone access and "Let desktop apps access your microphone". If they\'re on already, antivirus or work settings may be blocking it.'
        : 'The system won\'t let me use the microphone. Check your privacy and sound settings, then try again.';
    case 'lost':
      return 'The microphone cut out: it was unplugged, the input changed, or a Bluetooth headset switched modes. Try again.';
    case 'failed':
      return `I couldn't open the microphone${detail ? ` (${String(detail).slice(0, 120)})` : ''}. Check it is the input picked in ${sound}, then try again.`;
    default:
      return `I can't find a microphone. Plug one in and try again.${platform === 'darwin' ? '' : ` If one is plugged in, check it is the input picked in ${sound}.`}`;
  }
}
