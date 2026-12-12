# NoCap V7
Windows CMD, Node 20+, Python 3.11/3.12, MongoDB running. Copy .env.example to .env and add optional Google Fact Check key.
Terminal 1 from project root:
```
cd nlp
py -3.12 -m venv .venv
.venv\Scripts\activate.bat
python -m pip install --upgrade pip
pip install torch --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt
python -m uvicorn main:app --host 127.0.0.1 --port 8001
```
First inference downloads model weights; internet and disk space required. Retry if initial request times out. English claims only recommended. Terminal 2 from project root:
```
npm install
npm test
npm start
```
Open http://localhost:3000. Local NLP results are provisional, not proof. Graphs count sources, not truth probabilities. Wikipedia excerpts are evaluated; news headlines remain inconclusive. Full article extraction and semantic retrieval are not implemented. No paid API required. Public evidence searches transmit claims to providers; inference runs locally. Do not expose services publicly. Tests mock inference; actual model and live integration not tested.
