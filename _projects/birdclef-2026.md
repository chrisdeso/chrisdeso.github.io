---
title: BirdCLEF+ 2026
href: /blog/2026/12/listening-to-the-pantanal/
summary: A model that listens to 5 seconds of field audio from the Brazilian Pantanal and picks out which of 206 species are calling.
pitch: Can a model trained on clean recordings find frogs, birds and insects in noisy field audio from the Pantanal?
detail: Perch v2 embeddings · scikit-learn · TensorFlow · librosa · 7 classifiers, split by recording site
result: 0.870 ROC-AUC on held-out field recordings (logistic regression on Perch embeddings)
status: shipped
year: 2026
course: CS 4347
featured: true
order: 3
stack: [Perch embeddings, scikit-learn, TensorFlow, librosa]
links:
  writeup: /blog/2026/12/listening-to-the-pantanal/
  competition: https://www.kaggle.com/competitions/birdclef-2026
---
A multi-label species classifier for the BirdCLEF+ 2026 Kaggle competition. Each
5-second window of field audio can contain any number of species: frogs, birds,
insects, or none. I trained seven classifiers on Perch embeddings of 15k clean
training clips, picked one on validation sites, and scored the test sites once.
Logistic regression won; better features mattered more than a bigger model.

The writeup is also the class presentation: open it and press Present (or Shift+F).
