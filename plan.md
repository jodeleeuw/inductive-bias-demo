This web application will be an experiment to show human inductive biases in classification.

Initially, a person will be shown a sample of images from two categories. Then they will be asked to classify a set of new images into one of the two categories. When they are complete, the next person in the queue will be shown a random set of images from the previous person's classifications, and the process will repeat.

The goal is to see how the categories evolve over time as people classify images based on their own biases and interpretations. We will track how the categories change and analyze the patterns that emerge.

# backend

The backend will be built using firebase's realtime database. The app will be hosted on firebase hosting.

# frontend

The frontend will use jsPsych version 8.2 to handle the experiment flow. 

# stimuli

The stimuli will be generated SVG images. They will vary in size and texture. Texture will be generated with cross hatching lines that vary in density. Size will be varied by changing the radius of a circle.

# queue

When people go to the site, they will be put in a queue. When it is their turn, they will be shown the experiment. If more than 4 people are in the queue, a new chain will be started. Each chain will be independent of the others.

# dashboard

A dashboard will be created to monitor the progress of the experiment. It will show each chain and the classifications made by each participant. The dashboard will be updated in real-time as new data comes in.