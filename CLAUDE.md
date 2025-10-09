# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

An experimental web application demonstrating human inductive biases in classification through a "telephone game" style chain experiment. Participants classify SVG stimuli into two categories based on training examples from previous participants, creating evolutionary chains of category boundaries.

## Commands

### Development
```bash
# Start Firebase emulators (port 9000 for DB, 4000 for UI)
npm run emulators

# Start Vite dev server (in separate terminal)
npm run dev

# Export emulator data for persistence
npm run emulators:export

# Import previously saved emulator data
npm run emulators:import
```

### Build & Deploy
```bash
# Build for production
npm run build

# Deploy to Firebase Hosting
firebase deploy
```

## Architecture

### Core Workflow
1. **Queue System** (`src/queue.js`): Participants join a queue, assigned to chains with max 4 people per chain
2. **Experiment Flow** (`src/main.js` → `src/experiment.js`): Coordinates queue watching and jsPsych experiment
3. **Stimulus Generation** (`src/stimulus.js`): Generates 16 fixed SVG stimuli (4 radius × 4 density grid)
4. **Dashboard** (`dashboard.html` + `src/dashboard.js`): Real-time monitoring of all chains

### Chain Evolution Logic
- **First participant**: Shown 6 randomly selected stimuli from the 16-stimulus grid, randomly split 3-3 into categories A and B
- **Subsequent participants**: Shown 3 examples from category A + 3 from category B based on previous participant's classifications
- **Test phase**: All 16 stimuli presented in random order for classification
- Categories evolve as each participant's interpretation becomes training data for the next

### Database Structure (Firebase Realtime Database)
```
/chains
  /chain_0
    /participants
      /participant_xyz
        /startTime
        /completedAt
        /trainingStimuli: [{id, category}]
        /classifications
          /stim_0: {svg, radius, density, category, timestamp, trialIndex}
          /stim_1: ...

/queue
  /queueEntry_abc
    /participantId
    /chainId
    /joinedAt
    /status: "waiting" | "active"
```

### Firebase Configuration
- Dev mode auto-connects to emulator (localhost:9000) via `import.meta.env.DEV` check in `src/firebase-config.js`
- Database rules in `database.rules.json` (currently open read/write for development)

### Stimulus Parameters
- **Radius values**: [20, 40, 60, 80] pixels (size dimension)
- **Density values**: [0.4, 0.6, 0.75, 0.9] (crosshatch line density)
- **Total stimuli**: 16 fixed combinations in grid
- **Training set**: 6 stimuli (3 per category)
- **Test set**: All 16 stimuli

### Key Files
- `src/main.js`: Entry point, handles queue joining and experiment initialization
- `src/experiment.js`: jsPsych experiment setup, training/test phases, Firebase data persistence
- `src/queue.js`: Queue management, chain assignment logic (MAX_CHAIN_SIZE=4)
- `src/stimulus.js`: SVG generation functions, grid-based stimulus creation
- `src/dashboard.js`: Real-time dashboard with Firebase listeners
- `src/firebase-config.js`: Firebase initialization and emulator configuration

### Frontend Stack
- **Experiment framework**: jsPsych 8.2 with `html-button-response` plugin
- **Build tool**: Vite 5
- **Hosting**: Firebase Hosting (serves from `/dist`)
- **Backend**: Firebase Realtime Database

## Important Notes

- The 16 stimuli are deterministic (not random), generated from a 4×4 grid of radius/density combinations
- Queue system prevents race conditions by checking `lastParticipant.completedAt` before allowing next start
- Emulator data is ephemeral unless exported with `npm run emulators:export`
- Training stimuli are saved to classifications with `isTraining: true` flag for data continuity

### Abandonment Handling

The system automatically handles participants who leave during the experiment:

- **Heartbeat System**: Queue entries send heartbeat updates every 5 seconds via `startHeartbeat()`
- **Timeout Detection**: Entries without heartbeat for 20+ seconds are considered abandoned
- **Automatic Cleanup**: `cleanupAbandoned()` runs every 10 seconds via `watchQueue()`, removing:
  - Stale queue entries
  - Incomplete participant data (only if `completedAt` is missing)
- **onDisconnect Hook**: Firebase automatically removes queue entries when browser connection drops
- **beforeunload/pagehide**: Manual cleanup when user closes tab/navigates away (while still waiting in queue)
- Completed participant data is preserved even if connection drops
