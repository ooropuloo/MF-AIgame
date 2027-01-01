[中文](README.md) ／ English

# Games by MF AI 開搞

Games made with AI, one folder per game. The code and assets are public, and contributions are welcome.

| Game | What it is | Play |
|---|---|---|
| [COLDLIGHT (冷光)](coldlight/README.md) | First-person shooter that runs in the browser | <https://coldlight-mfai.pages.dev> |

The game's menus, subtitles and voice lines are in Traditional Chinese. So are the documents linked from this page.

## COLDLIGHT

[![The sunroom in Chapter 1: a heavily armored robot soldier walks up to the player, its two eyes glowing green](coldlight/docs/img/ch1-sunroom.webp)](coldlight/README.md)

A recon team lost contact after entering Sanatorium No. 7. Their last message was: "Their eyes are green." Your call sign is Coldlight One, and you are going in to find out why.

There is nothing to install. Open the link in a desktop or mobile browser and play with keyboard and mouse, touch, or a gamepad.

### Game modes

- **Single player**: six chapters, plus a bonus map called "Underground Platform" (地下月台), which is open from the start and takes a minute or two.
- **Co-op missions**: two to four players go through the chapters or the bonus map together.
- **Co-op defense**: one to four players hold a position against eight waves of enemies, in the "Operating Theater" (手術教室) or on the Underground Platform.
- **Versus**: every player for themselves or two teams, two to four per match, in the Operating Theater or on "Moonlit Rooftops" (月下屋頂), a sniper map with only bolt-action rifles and melee.

A multiplayer room holds up to four people. You can add one to three computer players to any multiplayer mode. They are teammates in the two co-op modes and opponents in versus, so you can also play versus alone.

**Voice teammate**: in co-op missions, the host can talk to a computer teammate. Turn on the microphone and tell it to follow, hold, go where you are looking, attack, cease fire, reload, operate a mission switch, destroy the feeder boxes in chapter 5 or turn on its flashlight, and it answers by voice. What you say and what it answers both appear as text in the lower left. Only one teammate talks; if there are more, it passes your orders on to them. Set it up under 設定 (Settings) → 語音隊友 (Voice teammate) with your own Gemini or Grok key. The key is stored encrypted in your browser and goes straight to Google or xAI, not to the game server; choose 只用這次 (this time only) and it is forgotten when you close or reload the page. Gemini has a daily free quota only if the key's project has billing turned off, and Google may use free-tier conversations to improve its products. Grok has no free quota. When the quota runs out, the teammate goes back to being a regular computer player.

### Controls

| Action | Keyboard and mouse | Gamepad (Xbox names) |
|---|---|---|
| Move | W A S D | Left stick |
| Look | Mouse | Right stick |
| Fire | Left button | RT |
| Aim | Right button | LT |
| Sprint | Shift | Press left stick |
| Crouch | C | B |
| Jump (jump forward to climb onto tables or over railings) | Space | A |
| Reload | R | X |
| Next weapon | Q, wheel | D-pad up |
| Rifle, pistol, flamethrower, rocket launcher | 1, 2, 3, 4 | None |
| Grenade | G | RB |
| Meteor strike | X | D-pad down |
| Hydra (hold to change element) | H | D-pad left |
| Melee | V | Press right stick |
| Interact | E | Y |
| Flashlight | F | LB |
| Microphone (multiplayer) | T | None |
| Pause | Esc, P | Start |

On a phone, hold it sideways. Drag on the left half of the screen to move and on the right half to look; everything else has an on-screen button. You can change the keyboard keys and move or resize the touch buttons in the settings.

### More about the game (in Chinese)

- **How to play, how it was made, how to run it yourself**: [COLDLIGHT README](coldlight/README.md)
- **Make a new map**: [How to add a map](coldlight/docs/ADD_MAP.md)
- **Write dialogue, documents or a new chapter**: [How to add story](coldlight/docs/ADD_STORY.md)

## Contributing

Anyone can open a pull request. The repository owner decides what gets merged. Please send pull requests to the `main` branch. [CONTRIBUTING.md](CONTRIBUTING.md) explains how to start and what is not accepted. To report a security vulnerability, do it privately as described in [SECURITY.md](SECURITY.md).

## License

The code is under the [Apache License 2.0](LICENSE). Asset licenses differ from game to game and are listed in each game's folder. For COLDLIGHT, see the [asset license](coldlight/LICENSE-ASSETS.md) and [asset sources](coldlight/ASSETS.md).

Made by MF AI 開搞 × Claude Opus 5.6 Max

Follow MF AI 開搞: [Facebook](https://www.facebook.com/61594628407625/) | [Instagram](https://www.instagram.com/mfarstmf/) | [YouTube](https://www.youtube.com/@MFAIKaigao)
