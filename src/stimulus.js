/**
 * Generate SVG stimulus card with variable number of circles and stripes
 * @param {number} numCircles - Number of circles on the card (1-4)
 * @param {number} numStripes - Number of stripes in each circle (1-4)
 * @param {number} width - SVG width
 * @param {number} height - SVG height
 * @returns {string} SVG string
 */
export function generateStimulus(numCircles, numStripes, width = 200, height = 200) {
  const circleRadius = 28;
  const centerX = width / 2;
  const centerY = height / 2;

  // Define circle positions based on count
  let circlePositions = [];

  if (numCircles === 1) {
    // 1 circle: centered
    circlePositions = [{ x: centerX, y: centerY }];
  } else if (numCircles === 2) {
    // 2 circles: vertical line
    const spacing = 45;
    circlePositions = [
      { x: centerX, y: centerY - spacing },
      { x: centerX, y: centerY + spacing }
    ];
  } else if (numCircles === 3) {
    // 3 circles: triangle (centered)
    const spacing = 50;
    circlePositions = [
      { x: centerX, y: centerY - spacing * 0.6 },
      { x: centerX - spacing * 0.6, y: centerY + spacing * 0.4 },
      { x: centerX + spacing * 0.6, y: centerY + spacing * 0.4 }
    ];
  } else if (numCircles === 4) {
    // 4 circles: square
    const spacing = 45;
    circlePositions = [
      { x: centerX - spacing, y: centerY - spacing },
      { x: centerX + spacing, y: centerY - spacing },
      { x: centerX - spacing, y: centerY + spacing },
      { x: centerX + spacing, y: centerY + spacing }
    ];
  }

  let circles = [];

  // Generate circles with stripes at defined positions
  for (const pos of circlePositions) {
    // Draw circle outline
    circles.push(`<circle cx="${pos.x}" cy="${pos.y}" r="${circleRadius}" fill="white" stroke="black" stroke-width="2"/>`);

    // Draw horizontal stripes
    if (numStripes > 0) {
      const stripeSpacing = (circleRadius * 2) / (numStripes + 1);

      for (let s = 1; s <= numStripes; s++) {
        const stripeY = pos.y - circleRadius + s * stripeSpacing;

        // Calculate stripe endpoints (where they intersect the circle)
        const dy = stripeY - pos.y;
        const dx = Math.sqrt(circleRadius * circleRadius - dy * dy);

        const x1 = pos.x - dx;
        const x2 = pos.x + dx;

        circles.push(`<line x1="${x1}" y1="${stripeY}" x2="${x2}" y2="${stripeY}" stroke="black" stroke-width="2"/>`);
      }
    }
  }

  const svg = `
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <rect x="5" y="5" width="${width - 10}" height="${height - 10}"
            fill="white" stroke="black" stroke-width="3" rx="10"/>
      ${circles.join('\n')}
    </svg>
  `;

  return svg;
}

/**
 * Generate a random stimulus
 * @param {number} minCircles - Minimum number of circles (1-4)
 * @param {number} maxCircles - Maximum number of circles (1-4)
 * @param {number} minStripes - Minimum number of stripes (1-4)
 * @param {number} maxStripes - Maximum number of stripes (1-4)
 * @returns {object} Stimulus object with SVG and parameters
 */
export function generateRandomStimulus(minCircles = 1, maxCircles = 4, minStripes = 1, maxStripes = 4) {
  const numCircles = Math.floor(Math.random() * (maxCircles - minCircles + 1)) + minCircles;
  const numStripes = Math.floor(Math.random() * (maxStripes - minStripes + 1)) + minStripes;

  return {
    svg: generateStimulus(numCircles, numStripes),
    numCircles,
    numStripes
  };
}

/**
 * Generate all 16 stimuli on a 4x4 grid (4 circle values x 4 stripe values)
 * @returns {array} Array of all 16 stimulus objects
 */
export function generateAllStimuli() {
  const stimuli = [];
  const circleValues = [1, 2, 3, 4];
  const stripeValues = [1, 2, 3, 4];

  let id = 0;
  for (const numCircles of circleValues) {
    for (const numStripes of stripeValues) {
      stimuli.push({
        svg: generateStimulus(numCircles, numStripes),
        numCircles,
        numStripes,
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
