# Inductive Bias Demo - Setup Instructions

This application demonstrates human inductive biases in classification through a chain experiment where participants classify stimuli based on previous participants' classifications.

## Prerequisites

- Node.js (v16 or higher)
- Firebase account
- Firebase CLI (`npm install -g firebase-tools`)

## Firebase Setup

1. Create a new Firebase project at [https://console.firebase.google.com/](https://console.firebase.google.com/)

2. Enable Realtime Database:
   - Go to "Realtime Database" in the Firebase console
   - Click "Create Database"
   - Start in test mode (you can configure security rules later)

3. Get your Firebase configuration:
   - Go to Project Settings (gear icon)
   - Scroll to "Your apps" and click the web icon (</>)
   - Register your app
   - Copy the Firebase configuration object

4. Update `src/firebase-config.js`:
   - Replace the placeholder values with your actual Firebase configuration

## Installation

```bash
# Install dependencies
npm install

# Login to Firebase
firebase login

# Initialize Firebase (if not already done)
firebase init

# Select:
# - Hosting
# - Realtime Database
# - Use existing project (select your project)
# - Use default settings
```

## Development

### Option 1: Local Development with Firebase Emulators (Recommended)

The app is configured to automatically use Firebase emulators when running in development mode. This allows you to develop and test without connecting to a live Firebase database.

```bash
# Terminal 1: Start Firebase emulators
npm run emulators

# Terminal 2: Start Vite development server
npm run dev

# The app will be available at http://localhost:5173
# Dashboard will be at http://localhost:5173/dashboard.html
# Firebase Emulator UI will be at http://localhost:4000
```

**Emulator Features:**
- Realtime Database emulator on port 9000
- Emulator UI on port 4000 (view and manage data)
- Data is cleared when emulators stop (unless exported)

**Save/Load Emulator Data:**
```bash
# Export current emulator data
npm run emulators:export

# Start emulators with previously saved data
npm run emulators:import
```

### Option 2: Development with Live Firebase

If you prefer to use a live Firebase database:

1. Update `src/firebase-config.js` with your Firebase project credentials
2. Run only the Vite dev server:

```bash
npm run dev
```

The app will connect to your live Firebase database instead of emulators.

## Building for Production

### Manual Deployment

```bash
# Build the project
npm run build

# Deploy to Firebase Hosting
firebase deploy
```

### Automatic Deployment (GitHub Actions)

The project is configured to automatically deploy to Firebase Hosting when you push to the `main` branch.

**Setup Instructions:**

1. **Generate a Firebase Service Account Key:**
   ```bash
   firebase login
   firebase projects:list
   # Note your project ID: inductive-bias-db62a
   ```

2. **Create a service account:**
   - Go to [Firebase Console](https://console.firebase.google.com/)
   - Select your project
   - Go to Project Settings (gear icon) → Service Accounts
   - Click "Generate New Private Key"
   - Save the JSON file securely

3. **Add the service account to GitHub Secrets:**
   - Go to your GitHub repository
   - Settings → Secrets and variables → Actions
   - Click "New repository secret"
   - Name: `FIREBASE_SERVICE_ACCOUNT`
   - Value: Paste the entire contents of the service account JSON file
   - Click "Add secret"

4. **Push to main branch:**
   ```bash
   git add .
   git commit -m "Your commit message"
   git push origin main
   ```

The GitHub Action will automatically:
- Install dependencies
- Build the project
- Deploy to Firebase Hosting

Check the "Actions" tab in your GitHub repository to monitor deployment progress.

## How It Works

### Experiment Flow

1. **Queue System**: When participants visit the site, they join a queue
2. **Chain Creation**: If more than 4 people are waiting, a new independent chain starts
3. **Training Phase**: Participants see examples from categories A and B
   - First participant: sees pre-generated stimuli (small/sparse = A, large/dense = B)
   - Subsequent participants: see random samples from previous participant's classifications
4. **Test Phase**: Participants classify new stimuli based on what they learned
5. **Data Storage**: All classifications are saved to Firebase Realtime Database

### Stimuli Generation

- **Type**: SVG circles with crosshatch texture
- **Size**: Controlled by circle radius (30-120px)
- **Texture**: Controlled by crosshatch line density (0.1-0.9)

### Database Structure

```
/chains
  /chain_0
    /id
    /createdAt
    /status
    /currentParticipant
    /participants
      /participant_xyz
        /startTime
        /completedAt
        /trainingStimuli
        /classifications
          /test_0
            /svg
            /radius
            /density
            /category
            /timestamp

/queue
  /queueEntry_abc
    /participantId
    /chainId
    /joinedAt
    /status
```

## Dashboard

Access the real-time dashboard at `/dashboard.html` to monitor:
- All active chains
- Participant progress
- Classification results
- Category distributions
- Individual stimuli with parameters

## Configuration

### Adjust Experiment Parameters

Edit `src/stimulus.js`:
- `generateInitialStimuli()`: Change initial training set size
- `generateTestStimuli()`: Change test set size
- Radius and density ranges

Edit `src/queue.js`:
- `MAX_QUEUE_SIZE`: Change when new chains are created (default: 4)

Edit `src/experiment.js`:
- Training/test phase instructions
- Number of samples shown to subsequent participants

## Security Notes

The current Firebase rules allow open read/write access for development. Before deploying to production, update `database.rules.json` with appropriate security rules:

```json
{
  "rules": {
    "chains": {
      ".read": true,
      ".write": "auth != null"
    },
    "queue": {
      ".read": true,
      ".write": true
    }
  }
}
```

## Troubleshooting

### Firebase connection issues
- Verify your configuration in `src/firebase-config.js`
- Check that Realtime Database is enabled in Firebase console
- Ensure database rules allow read/write access

### Build errors
- Run `npm install` to ensure all dependencies are installed
- Check Node.js version (should be v16+)

### Queue not progressing
- Check Firebase Realtime Database for stuck entries
- Verify the queue logic in `src/queue.js`
- Clear old queue entries manually if needed
