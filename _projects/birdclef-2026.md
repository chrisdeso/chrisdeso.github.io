---
title: BirdCLEF+ 2026
pitch: Can a model trained on clean recordings find frogs, birds and insects in noisy field audio from the Pantanal?
status: active
year: 2026
course: CS 4347
featured: true
order: 2
stack: [Perch embeddings, scikit-learn, TensorFlow, librosa]
links:
  writeup: /blog/2026/12/listening-to-the-pantanal/
  competition: https://www.kaggle.com/competitions/birdclef-2026
---
A multi-label species classifier for the BirdCLEF+ 2026 Kaggle competition.
Each 5-second window of field audio from recorders in the Brazilian Pantanal can
contain any number of species: frogs, birds, insects, or none. I compare logistic
regression and an MLP trained on Perch embeddings of the clean training clips,
then test how well they hold up on the noisy field recordings.

The [write-up](/blog/2026/12/listening-to-the-pantanal/) works as a blog post and also as the
class presentation: press ▶ Present or Shift+F.
