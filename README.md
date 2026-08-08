# Neural Network Car Simulation

A self-driving car simulation in the browser: cars are controlled by small
feedforward neural networks trained through mutation and selection (a simple
genetic algorithm) rather than backpropagation.

## Features
- Custom neural network implementation (no ML library — written from scratch)
- Ray-cast sensors for obstacle/road-edge detection
- Procedural road generation and traffic
- Live visualization of the network's activations while it drives
- Mutation-based evolution across generations

## Tech stack
React + TypeScript, Vite, HTML Canvas

## Setup
```bash
npm install
npm run dev
```
