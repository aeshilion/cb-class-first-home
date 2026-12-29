# My First Home: Five Fixes

A small class for the Class Builder: five jobs for a first home. Each module has one film with five steps, one slide and a quiz.

| Module | What you see inside |
|---|---|
| Clear a blocked sink | The clog leaves the bend and the water runs again |
| Bleed a radiator | The air leaves through the vent and the water rises |
| Stop a dripping tap | The old washer lets water through, the new one closes |
| Hang a shelf | The plug spreads in the wall when the screw goes in |
| Renew a silicone joint | Water creeps behind the old joint, the new one keeps it out |

No electric or gas repairs. The player shows the text of a slide, not the text of a module, so the safety notes stand first in every slide text.

Import: `class-builder import-class <owner>/<repo> --server <url>`. All mp4 files are in Git LFS.

## Change something

- `data/` holds the texts. `node tools/build.mjs` writes the mapping, the module texts and the slides from them. The quizzes and `assets/` are edited by hand.
- `node tools/build.mjs --films <folder>` also takes the films, chapters and title pictures from the paths in `source`. It stops if the chapters of a film differ from `title` and `done` in `data/films.json`.
- The films travel with a push only if `.git/hooks/pre-push` runs `git lfs pre-push "$@"`. In a fresh clone run `git lfs push origin main` by hand.

The woman in the pictures does not exist. The pictures are made with AI from a 3D model, and the voice is computer-generated. Made by EA Projektentwicklung.
