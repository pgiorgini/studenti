# Studenti

Web app per tenere traccia di tesisti, stagisti e dottorandi. Tutti i dati sono salvati sul tuo Google Drive, quindi sono accessibili da qualsiasi browser dopo il login con Google.

## Fase 1: anagrafica

- Elenco studenti con filtro per tipo (triennale, magistrale, PhD, stage) e ricerca
- Aggiunta, modifica, archiviazione e ripristino
- Link diretto alla cartella Drive di ogni studente

## Fase 2: pagina dello studente

Cliccando sul nome di uno studente si apre la sua pagina, con:

- i dati anagrafici
- i **meeting**, dal più recente: per ognuno note scritte nell'app, trascrizioni (file caricato o testo incollato) e altri file (slide, bozze…). Si possono aggiungere file a un meeting già registrato.
- i **documenti** (versioni della tesi, paper, report…): si trascinano nella pagina senza dover registrare un meeting, con tipo, data e una nota facoltativa
- le **decisioni**: inserite durante il meeting o in qualsiasi momento, con la spunta per segnarle come completate

## Fase 3: chiedi all'archivio

Il pulsante **Chiedi all'archivio** (e il link "Chiedi su …" nella pagina di uno studente) apre una pagina dove fare domande in linguaggio naturale su tutto il materiale: anagrafica, decisioni, note e trascrizioni dei meeting, note dei documenti e, se si vuole, il contenuto dei PDF (tesi, paper). Claude risponde indicando da dove prende ogni informazione, ad esempio _[Rossi Mario, meeting del 2026-11-20]_.

- Serve una **chiave API di Anthropic** (a pagamento): si crea su https://console.anthropic.com/settings/keys dopo aver aggiunto un credito in Billing. Si inserisce una volta nella pagina e resta salvata solo in quel browser.
- Non c'è un server: l'app legge il materiale da Drive e lo invia direttamente a Claude (modello Claude Opus 5.5) insieme alla domanda. Il costo dipende dalla dimensione dell'archivio e viene mostrato prima e dopo ogni risposta; le domande successive entro 5 minuti costano molto meno grazie alla cache.
- Se l'archivio supera circa 900.000 token, l'app chiede di restringere a un singolo studente o di escludere i PDF.
- Privacy: i testi vengono inviati ad Anthropic solo quando si fa una domanda; via API non sono usati per addestrare i modelli.

## Come sono organizzati i dati su Drive

```
Tesisti/
  Rossi Mario (Magistrale)/
    studente.json      <- anagrafica
    Decisioni.md       <- elenco leggibile delle decisioni
    decisioni.json     <- le stesse decisioni, nel formato usato dall'app
    Documenti/         <- tesi, paper e altri file (la nota è nella descrizione del file)
    Meeting/
      2026-12-01 - Revisione capitolo 2/
        Note 2026-12-01.md
        Trascrizione 2026-12-01.txt
        ...file caricati
    ...                <- nelle prossime fasi: papers, tesi
```

L'app usa il permesso `drive.file`: vede solo le cartelle e i file che ha creato lei, non il resto del tuo Drive.

## Configurazione (una sola volta)

### 1. Creare il Client ID OAuth su Google Cloud

1. Vai su https://console.cloud.google.com/ con l'account dell'università e crea un nuovo progetto (es. "Studenti").
2. **API e servizi → Libreria**: cerca "Google Drive API" e clicca **Abilita**.
3. **API e servizi → Schermata consenso OAuth**: tipo utente **Interno** (solo account dell'ateneo), compila nome app ed email, salva.
4. **API e servizi → Credenziali → Crea credenziali → ID client OAuth**:
   - Tipo di applicazione: **Applicazione web**
   - Origini JavaScript autorizzate:
     - `https://pgiorgini.github.io`
     - `http://localhost:5173` (per provarla in locale)
5. Copia il **Client ID** (finisce con `.apps.googleusercontent.com`).

Se la console non ti lascia creare progetti, l'ateneo potrebbe limitarlo: in quel caso serve una richiesta all'IT.

### 2. Pubblicare su GitHub Pages

1. Nel repository: **Settings → Secrets and variables → Actions → Variables → New repository variable**
   - Nome: `GOOGLE_CLIENT_ID`, valore: il Client ID copiato sopra.
2. **Settings → Pages → Source: GitHub Actions**.
3. Ogni push su `main` pubblica l'app su `https://pgiorgini.github.io/studenti/`.

### Provarla in locale

```bash
cp .env.example .env.local   # e inserisci il Client ID
npm install
npm run dev                  # apri http://localhost:5173
```
