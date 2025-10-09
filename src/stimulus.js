/**
 * Generate SVG stimulus with variable size and texture
 * @param {number} radius - Circle radius (controls size)
 * @param {number} density - Crosshatch line density (0-1, controls texture)
 * @param {number} width - SVG width
 * @param {number} height - SVG height
 * @returns {string} SVG string
 */
export function generateStimulus(radius, density, width = 200, height = 200) {
  const centerX = width / 2;
  const centerY = height / 2;

  // Generate diagonal crosshatch lines based on density
  const spacing = Math.max(3, 30 * (1 - density)); // Higher density = smaller spacing
  const lines = [];

  // Diagonal lines (top-left to bottom-right: /)
  for (let offset = -radius * 2; offset <= radius * 2; offset += spacing) {
    const linePoints = [];

    // Generate points along the diagonal line
    for (let t = -radius; t <= radius; t += 1) {
      const x = t;
      const y = t + offset;

      // Check if point is within circle
      const distFromCenter = Math.sqrt(x * x + y * y);
      if (distFromCenter <= radius) {
        linePoints.push({ x: centerX + x, y: centerY + y });
      }
    }

    if (linePoints.length >= 2) {
      const start = linePoints[0];
      const end = linePoints[linePoints.length - 1];
      lines.push(`<line x1="${start.x}" y1="${start.y}" x2="${end.x}" y2="${end.y}" stroke="black" stroke-width="1"/>`);
    }
  }

  // Diagonal lines (top-right to bottom-left: \)
  for (let offset = -radius * 2; offset <= radius * 2; offset += spacing) {
    const linePoints = [];

    // Generate points along the diagonal line
    for (let t = -radius; t <= radius; t += 1) {
      const x = t;
      const y = -t + offset;

      // Check if point is within circle
      const distFromCenter = Math.sqrt(x * x + y * y);
      if (distFromCenter <= radius) {
        linePoints.push({ x: centerX + x, y: centerY + y });
      }
    }

    if (linePoints.length >= 2) {
      const start = linePoints[0];
      const end = linePoints[linePoints.length - 1];
      lines.push(`<line x1="${start.x}" y1="${start.y}" x2="${end.x}" y2="${end.y}" stroke="black" stroke-width="1"/>`);
    }
  }

  const svg = `
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <circle cx="${centerX}" cy="${centerY}" r="${radius}" fill="none" stroke="black" stroke-width="2"/>
      ${lines.join('\n')}
    </svg>
  `;

  return svg;
}

/**
 * Generate a random stimulus
 * @param {number} minRadius - Minimum circle radius
 * @param {number} maxRadius - Maximum circle radius
 * @param {number} minDensity - Minimum texture density (0-1)
 * @param {number} maxDensity - Maximum texture density (0-1)
 * @returns {object} Stimulus object with SVG and parameters
 */
export function generateRandomStimulus(minRadius = 20, maxRadius = 80, minDensity = 0.4, maxDensity = 0.9) {
  const radius = Math.random() * (maxRadius - minRadius) + minRadius;
  const density = Math.random() * (maxDensity - minDensity) + minDensity;

  return {
    svg: generateStimulus(radius, density),
    radius,
    density
  };
}

/**
 * Generate all 16 stimuli on a 4x4 grid (4 radius values x 4 density values)
 * @returns {array} Array of all 16 stimulus objects
 */
export function generateAllStimuli() {
  const stimuli = [];
  const radiusValues = [20, 40, 60, 80];
  const densityValues = [0.4, 0.53, 0.66, 0.8];

  let id = 0;
  for (const radius of radiusValues) {
    for (const density of densityValues) {
      stimuli.push({
        svg: generateStimulus(radius, density),
        radius,
        density,
        id: `stim_${id++}`
      });
    }
  }

  return stimuli;
}

/**
 * Generate an initial set of stimuli for the first participant in a chain
 * Randomly selects 6 stimuli from the full 16-stimulus grid and assigns categories
 * @param {number} count - Number of stimuli to generate
 * @returns {array} Array of stimulus objects with category assignments
 */
export function generateInitialStimuli(count = 6) {
  const allStimuli = generateAllStimuli();
  const halfCount = Math.floor(count / 2);

  // Shuffle and select count stimuli
  const shuffled = allStimuli.sort(() => Math.random() - 0.5);
  const selected = shuffled.slice(0, count);

  // Shuffle again before assigning categories
  const finalShuffled = selected.sort(() => Math.random() - 0.5);

  // Assign first half to category A, second half to category B
  for (let i = 0; i < halfCount; i++) {
    finalShuffled[i].category = 'A';
  }
  for (let i = halfCount; i < count; i++) {
    finalShuffled[i].category = 'B';
  }

  return finalShuffled;
}

/**
 * Generate test stimuli for classification
 * Uses all 16 stimuli from the grid
 * @returns {array} Array of stimulus objects without category assignments
 */
export function generateTestStimuli() {
  const allStimuli = generateAllStimuli();

  // Shuffle for random presentation order
  return allStimuli.sort(() => Math.random() - 0.5);
}
