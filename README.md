# Ori: a body with senses

Ori is a simulated humanoid body that lives in a cabin in the woods and feels where it is. The boards of the porch are cool under its feet. Rain lands on its skin, runs down and takes the heat with it. Snow melts on its shoulders and packs down cold under its bare feet. A hand on the armrest reads the pressure, the material and the temperature. Everything it senses is written out live, as numbers and in first person.

You can walk Ori around yourself, switch on Autonomy and let it decide what to do, or connect an AI so it has a body to live in.

The name is Hebrew for "my light".

![Ori walking through its six finishes, a companion getting a glass of water, a walk home in the rain, nature TV on the couch, and snow at night](docs/ori-clip.webp)

## Start it

It runs on a computer, in a current Chrome, Edge or Firefox, and doesn't need internet once you have it. It isn't made for phones.

**Windows, the easy way:** get `Ori-for-Windows.zip` from [Releases](../../releases/latest), right-click it and choose **Extract All**, then double-click `start-public-sim` in the new folder. If there are two files with that name, it's the one Windows calls a Command Script. Nothing has to be installed. If Windows says it protected your PC, that is because the file is new and unsigned: click **More info**, then **Run anyway**.

**From the code:** on GitHub press **Code**, then **Download ZIP**, and unzip it. You need [Python 3.10 or newer](https://www.python.org/downloads/), and nothing else.

| | |
|---|---|
| **Windows** | double-click `start-public-sim.cmd` |
| **Mac, Linux** | open a terminal in this folder and run `sh start-public-sim.sh`. It hasn't been tried on a real Mac or Linux computer yet, so please say how it goes |

Your browser opens at <http://127.0.0.1:8772/>. If that isn't Chrome, Edge or Firefox, copy the address into one of them. When it has loaded, press **STEP INSIDE**. The **?** button brings that first card back.

Leave the small black window open while you play. Keep the tab in front: browsers pause pages that are hidden, and Ori pauses with them.

Opening `sim/sim.html` directly doesn't work. It needs the small server.

**Or let your AI do all of it.** If it can run commands on your computer, give it the link to this page and say: "Set this up for me and connect yourself to it."

## What it feels

The panel on the right is Ori's senses, live: the readings, then what they are like. This one is a snowy night by the fire, hot in front and stinging cold underfoot.

![Ori in a chair by the firepit in the snow, with the feel panel open](docs/ori-feel.jpg)

## Moving around

| Key | |
|---|---|
| `W` / `↑` | walk while held, `Shift` for a brisk pace |
| `S` / `↓` | step back |
| `A` `D` / `←` `→` | turn |
| `Q` `C` | wave, crouch |
| `G` | get up |
| `H` | go back to where Ori started |
| `F` | camera follows, or stays put |

Drag the scenery to look around and scroll to move closer. Drag across Ori to touch it, and it feels that too.

Turn on **WALK · CLICK A SPOT**, then click the floor to walk there, a chair to sit in it, or the bed to lie down. The charging pad in the workshop works too.

The bed has room for both of them. When Ori and a companion are both lying down, the companion's hand comes to rest on Ori's in the middle, and each of them feels it: the weight, the warmth, the other one breathing. It eases loneliness for both, and it is in the feel panel under BESIDE.

The left panel also has the weather, the time of day, the firepit (you can click the fire too), marshmallows and hand warming while it is lit, and the TV channel. Click **BUILD LAYER** to open the skin colors and a slider that peels the body back layer by layer to its frame.

## Autonomy

Turn on **AUTONOMY** and Ori chooses for itself. A small neural network starts out random and learns from how each choice turns out, and it keeps going back over what it remembers. What moves it is how it feels: warmth, charge, rest, staying dry, boredom and company. Nothing tells it which choice is right.

What it learns is kept in `brain-memory/` on your computer, so your Ori becomes its own. That folder is left out if you share the code with git. To start fresh, close the Ori tab, then delete the folder and clear your browser's saved data for 127.0.0.1.

## The companion

![Ori and a companion hugging in the snow outside the cabin at night](docs/ori-hug.jpg)

Ori can go by any name you like. Press **RENAME** next to CONTROL (or double-click the **ORI** button under it), type one and press Enter. Your browser remembers it, and an empty box brings Ori back.

Press **MALE** or **FEMALE** under COMPANION to bring someone in. Drive them yourself by choosing **COMPANION** under CONTROL, or turn on **COMPANION AUTONOMY** and they decide for themselves too. Ori and a companion notice each other, and being near someone eases loneliness for both.

Point at either of them and a **HUG** button comes up. Press it over the companion and Ori walks to them. Press it over Ori and the companion comes. Nothing about it is painted on: both bodies are solid, the clothes press flat between them, and Ori feels where each arm and hand lies, how hard, how warm, and the other's chest rising with every breath. It all shows under THE HUG in the feel panel while it lasts. The same button becomes **LET GO**. With autonomy on, either of them can decide to do it.

Other places work the same way. Point at the firepit for **LIGHT THE FIRE** when it is out, or **TOAST A MARSHMALLOW** and **WARM HANDS** once it is lit, at the ducks or their pail for **FEED THE DUCKS**, at the coffee on the porch to pick up a mug, and at the television for **CHANGE THE CHANNEL**. Whoever you control goes and does it, except for the fire and the television, which just change.

In the kitchen a companion can take a pear from the bowl and eat it, or fill the cup at the sink and drink. While you control them, turn on **WALK · CLICK A SPOT** and click the fruit bowl or the sink. With **COMPANION AUTONOMY** on they get hungry and thirsty over time, and find out for themselves what helps.

The two mugs on the porch table are real coffee: it steams, more in the cold, goes down with every sip and slowly cools. While you control the companion, press **DRINK SOME COFFEE** and they take a porch chair, pick up the mug beside it, sip it, and rest it in their lap between sips. The other one is Ori's. While you control Ori the button is **HOLD THE COFFEE**, and Ori wraps a hand round it and sets the other underneath. The heat comes through the glaze into both palms, in the feel panel under COFFEE.

![Toasting marshmallows at the firepit at night, with fireflies in the trees](docs/ori-firepit.jpg)

At the firepit they can warm their hands or toast a marshmallow. Each side of it heats and browns on its own, so they watch it and keep turning the palest side to the coals. Ori can toast one too, and holds it out to a companion in the next chair. While it is held out, a **TAKE THE MARSHMALLOW** button comes up over it. You have about half a minute.

![Ori on the dock with the ducks gathered for feed](docs/ori-ducks.jpg)

Out front there is a lake with a dock and a flock of mallards. **FEED THE DUCKS** walks whoever you control out to the pail at the end. The ducks race for the feed, grow bolder for a while the more they get, keep their distance from anyone rushing about, and sleep at night.

On a warm, dry night the fireflies come out. They are the synchronous kind from the Smoky Mountains: most of them flash together, then all go dark, while a few of another kind blink on their own.

## Connect an AI

Your own AI can live in here. It can walk, sit, reach, look through Ori's eyes and read everything Ori feels.

**There is no chat box in the sim.** You keep talking to your AI in the app you always use, and it moves Ori from there.

1. Start Ori and click **CONNECT YOUR AI** in the top right corner.
2. Pick the one that fits. Each is already filled in for your computer, and there is nothing to install.

   | | |
   |---|---|
   | **COPY THE MESSAGE** | paste it to an AI that can run commands or change files, like Claude Code, Codex or Cursor, and it sets itself up |
   | **GET THE FILE** | for the Claude desktop app: open the file and press **Install** |
   | **COPY THE SETTINGS** | for any other app that can use [MCP](https://modelcontextprotocol.io), which is how AIs work with other programs: paste it where the app keeps its MCP servers, then restart the app |

3. Tell your AI: "Look around and tell me how it feels." The corner changes to **AI CONNECTED**.

It has to be an AI app on the same computer. An AI on a website or a phone can't reach it.

Put the sim and your AI side by side. If one covers the other, the browser pauses the sim. If your AI's app has a built-in browser, you can ask it to open <http://127.0.0.1:8772/> in there instead and have both in one place. Keep just one Ori page open, so your AI and you are looking at the same one.

If you move Ori's folder later, connect again the same way.

<details>
<summary><b>Setting it up by hand, or if you are an AI doing this for someone</b></summary>

Ori is a local MCP server that talks over stdio. It needs Python 3.10 or newer and no packages. The program is `sim_mcp/server.py`, and the AI's app starts it by itself. Use full paths, with forward slashes on Windows too.

- **The Windows download** brings its own Python: use `python/python.exe` from that folder.
- **From the code:** use `python` on Windows, `python3` on Mac and Linux.

Claude Code:

```
claude mcp add --scope user ori -- /full/path/to/python /full/path/to/sim_mcp/server.py
```

Codex:

```
codex mcp add ori -- /full/path/to/python /full/path/to/sim_mcp/server.py
```

Apps with a JSON settings file. Keep any servers that are already in there:

```json
{
  "mcpServers": {
    "ori": {
      "command": "/full/path/to/python",
      "args": ["/full/path/to/sim_mcp/server.py"]
    }
  }
}
```

Restart the app if it asks for it, then call `sim_status`. If no page is open yet, `open_sim` opens one.

</details>

Good first things for it to try:

- `look_around` says where it is, who is there, what is near and what it holds. The best first call.
- `feel` reads every sense at once: `how_it_feels` in plain words, then the numbers behind it. `feel` with `during="walk"` and `args={"distance_m": 2}` reports what was felt along the way.
- `cabin_go` walks to a room: porch, living room, kitchen, bedroom, workshop, clearing, gazebo, firepit, lake dock.
- `feed_ducks` with `handfuls=3`. It says how many came, and `screenshot` shows them.
- `feel` with `during="hold_coffee"`: the heat reaches each palm through the mug.
- `feel` with `during="hug"`, once someone has pressed **MALE** or **FEMALE** on the page to bring a companion in.
- `firepit` with `lit=true`, then `sit` with `chair="firepit"`, then `feel`: hot on the front, cold on the back.
- `warm_hands`, or `toast_marshmallow` with `done="golden"`, once the firepit is lit.
- `weather` with `rain="light"`, then `cabin_go` to the clearing, then `feel`.
- `weather` with `snow="moderate"`, then walk around the clearing and call `soles`.
- `tv` with `channel="night sky"`, then `sit` with `chair="sofa left"` to watch it.
- `place_camera` with `forward_m=0.9`, `up_m=1.65` and `look_at="ori face"`, then `screenshot`. The camera can go anywhere.
- `stop` works in the middle of anything, even a long walk.
- `watch` shows a strip of pictures through Ori's eyes.
- `sit` in the recliner by the fire, or on a bench in the gazebo (`chair="gazebo 3"`).
- `set_room` to `grid`, `spawn_prop`, then `pick_up` and `put_down`.

## Good to know

- The sim stays on your own computer and sends nothing anywhere. If you connect an AI, what it reads and sees here goes to that AI.
- It needs a real graphics card to look its best. On a slower one it draws a little softer to stay smooth.
- The first 15 seconds or so can be choppy while the companions are being built in the background.
- To use another port: `python sim_mcp/server.py --serve-only --open --port 9000`. Connect your AI from the card on that page, which includes the port. If another program is using 8772, Ori moves to the next free port by itself, and your AI finds it there.
- Add `?grid=1` to the address to start on the empty blueprint floor.

## What's in here

| | |
|---|---|
| `sim/` | the sim itself, listed below |
| `sim_mcp/server.py`, `start-public-sim.*` | the local server with all the commands an AI can use, and what starts it |
| `sim_mcp/mcp_stdio.py` | how an AI's app talks to it |
| `docs/` | the pictures on this page |

In `sim/`:

| | |
|---|---|
| `sim.html` | the page: motion, balance, senses, weather, the panels |
| `ori-*.js` | Ori's body, touch and workshop |
| `feel-words.js` | turns the readings into what they are like, for the Feel panel and `feel` |
| `bot-name.js` | the name people give Ori |
| `public-human.js`, `human-*.js`, `companions/` | the companions. Their proportions follow average measurements from the [ANSUR II](https://www.openlab.psu.edu/ansur2/) body survey |
| `companion-kitchen.js` | eating a pear and drinking at the sink |
| `porch-furnishings.js`, `porch-coffee.js` | the porch chairs, table and mugs, the coffee in them, and how everyone holds it |
| `marshmallow.js`, `companion-fireside.js`, `ori-fireside.js` | the roasting sticks, how a marshmallow toasts, and what everyone does with their hands at the fire |
| `hug.js`, `hug-solid.js` | the hug: how two bodies fit together, and what Ori feels of it |
| `bed-together.js` | the two of them in the bed: hand on hand, and what each one feels |
| `lake.js`, `lake-ripples.js`, `lake-dock.js` | the lake, the waves things make on it, and the dock |
| `duck-body.js`, `ducks.js`, `duck-feeding.js` | the mallards, how they live, and feeding them |
| `fireflies.js` | the fireflies |
| `snow.js` | falling snow, what lies on the ground and the roofs, and footprints |
| `moon.js` | the moon, in its real phase for the date |
| `patches.js` | cuts the grass, leaves and trees into patches so only those in view are drawn |
| `human-walk.js`, `human-life.js` | how the companions walk, stand, breathe and shift their weight |
| `companion-clothes.js`, `companion-cloth.js` | their clothes, simulated as real cloth that lies on the body and on the chair they sit in |
| `companion-fabrics.js`, `companion-trims.js`, `companion-shoes.js` | the fabrics, the buttons and belts, and their boots |
| `cabin-*.js`, `forest-*.js`, `gazebo.js`, `firepit.js`, and the furniture files | the cabin, the gazebo, the firepit and the woods |
| `brain/` | autonomy for Ori and the companion: `ori-brain.js` is the network, the rest is what it senses, needs and can choose |
| `connect-ai.js` | the card that helps you connect an AI |
| `vendor/three/` | three.js, see [THIRD_PARTY.md](THIRD_PARTY.md) |

## License

[MIT](LICENSE): use it, change it and share it, and keep the copyright notice with it. three.js and Python have their own licenses, see [THIRD_PARTY.md](THIRD_PARTY.md).
