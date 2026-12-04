# Zuma-hackweek

A web-based **Zuma**-style game prototype built with HTML5 Canvas and JavaScript for **openSUSE Hack Week**, developed and tested locally on an openSUSE Virtual Machine.

## Implemented Features
- **Arena & Spiral Track:** Temple-themed arena featuring a 3-loop spiral path leading to the *skull pit*.
- **Match-3+ & Combo Mechanics:** Matching 3 or more same-colored orbs, particle effects, and combo streak *popups*.
- **Cannon Controls & Swap:** Firing orbs and swapping between active and next orb colors (*swap*).
- **Lives System & Progression:** Player lives management, *Game Over* / *Play Again* flow, and web project packaging (`index.html`, `game.js`, `README.md`).

## How to Run & Test Locally
1. Enter the project directory on the openSUSE VM:
   `cd ~/hackweek-zuma/Zuma`
2. Start the local HTTP server:
   `python3 -u -m http.server 8080 --bind 127.0.0.1`
3. Open `[http://127.0.0.1:8080](http://127.0.0.1:8080)` in your browser to play the prototype.

## Next Steps During Hack Week
- Refine *chain reaction* mechanics and *level/wave progression* details.
- Clean up code documentation and testing workflows on the openSUSE environment.
