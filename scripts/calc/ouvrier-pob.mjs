// Un Path of Building par ouvrier : voir lancerPobEnParts (pob-natif.mjs).
import { parentPort, workerData } from 'node:worker_threads';
import { lancerPob } from './pob-natif.mjs';

parentPort.postMessage(lancerPob(workerData.script, workerData.entree));
