> **Note:** This document is an AI-assisted literature summary compiled for internal product design. Approximate effect sizes and citations should be verified against primary sources before being quoted publicly.

# Evidence-Based Language Learning: Research Report for Feature Design

**Scope:** An open-source, community-driven platform that combines structured courses (like Babbel), SRS decks (like Anki), GitHub-style contributions and plugins, with deliberate support for less-taught languages.

**Confidence note:** I checked these facts with web search: FSRS parameter counts and optimizer fields, Thomson 2018, Kim & Webb 2022, and the Memrise/Duolingo community changes. Everything else comes from established literature I know well. Effect sizes are approximate, so check exact figures before quoting them publicly.

---

## 1. Spaced Repetition (SRS)

**What it is.** Reviews are spread out over time, with intervals that grow as an item becomes more stable in memory. The main algorithm families:

- **Leitner (1972).** Physical boxes. Each correct answer moves a card up a box with a longer interval; a miss sends it back to box 1. Easy to understand and fine on paper, but it doesn't adapt to the individual learner.
- **SM-2 (Wozniak, 1987/1990; Anki's legacy scheduler).** Each card has an "ease factor" (EF ≥ 1.3). After a correct answer, interval × EF. Known problems:
  - "Ease hell": repeated "Hard" answers ratchet EF down permanently.
  - It ignores how overdue a review was.
  - Its parameters are not fitted to any real data.
- **Half-Life Regression (Settles & Meeder, 2016, Duolingo).** A logistic or regression model of each word's memory half-life, using lexical features.
- **FSRS (Free Spaced Repetition Scheduler; Jarrett Ye et al.).**
  - Papers: Ye, Su & Cao 2022, KDD, "A Stochastic Shortest Path Algorithm for Optimizing Spaced Repetition Scheduling"; Su, Ye et al. 2023, IEEE TKDE.
  - Built on the **DSR model**, which tracks three quantities:
    - **Difficulty (D):** a 1–10 value per card.
    - **Stability (S):** the interval at which recall probability falls to 90%.
    - **Retrievability (R):** the current recall probability, from a power-law forgetting curve R(t, S).
  - Each review updates D and S according to the grade and the R at review time. Lower R at a successful review gives a larger stability boost, which is the "desirable difficulty" effect built into the formula.
  - **Versions:**
    - FSRS-4.5: 17 parameters.
    - FSRS-5: 19 parameters; added short-term and same-day review effects.
    - FSRS-6: 21 parameters. Adds w20, a trainable forgetting-curve decay, so the curve's shape is personalised. Also refines same-day handling.
  - The user picks a **desired retention** (e.g. 0.90) and intervals are derived from it.
  - Default in Anki since 23.10.
  - **Optimisation:** parameters are fitted per user (or per deck preset) by gradient descent on log-loss, using that user's review history. In practice you want roughly 1,000+ reviews first; before that, use the defaults.

**Evidence.**
- *Spacing in general: very high.*
  - Cepeda et al. 2006 meta-analysis (Psych. Bulletin, 317 experiments).
  - Cepeda et al. 2008: the best gap depends on how long you need to retain the material (the "ridgeline").
  - Dunlosky et al. 2013 rated distributed practice "high utility".
  - In L2 specifically: Kim & Webb 2022 (*Language Learning*): 48 studies, g ≈ 0.81, with larger effects on delayed post-tests.
- *Algorithm comparisons: moderate to high, but mostly predictive accuracy, not learning-outcome RCTs.* The open-source srs-benchmark (≈10k Anki users' revlogs; open-spaced-repetition on GitHub) shows FSRS clearly beating SM-2, HLR and Leitner on log-loss and RMSE. Better prediction should mean fewer reviews for the same retention. That is plausible, but no controlled trial on learning outcomes has shown it.

**Product implications.**
- Ship FSRS-6 as the default scheduler. Reference implementations: `fsrs-rs` (Rust; WASM-able), `ts-fsrs`, `py-fsrs`.
- Keep the scheduler behind a plugin interface. Leitner/SM-2 are useful for import compatibility and teaching.
- Per-user, per-preset optimisation on-device or in a background job. Show the desired-retention slider together with a workload estimate (FSRS has a simulator for this).
- Store an append-only revlog (minimum spec in the next table). Store it from day one, even if you launch with SM-2, because the history can't be rebuilt later.

| Field | Why |
|---|---|
| `review_id` (UUID), `card_id`, `note_id`, `user_id`, `deck_id`/`preset_id` | Chain reviews per card; allow per-preset optimisation |
| `review_time` (UTC ms epoch) **+ user timezone/day-cutoff offset** | Elapsed time, and same-day vs cross-day logic |
| `rating` (1 Again, 2 Hard, 3 Good, 4 Easy) | Core optimiser input |
| `state_before` (New/Learning/Review/Relearning) and review type (scheduled, manual/cram, filtered, rescheduled, reset) | The optimiser must exclude or handle manual and cram reviews |
| `duration_ms` | Optional input; useful for hesitation analytics and fraud detection |
| `scheduled_interval`, `elapsed_days/seconds`, `last_review_time`, D/S/R before and after, `scheduler_name+version+params_hash` | Audit trail, A/B tests, recomputation |
| `card_template_id`, direction (L1→L2, L2→L1), exercise type (typed, MC, audio, cloze) | Productive and receptive recall have different difficulty, so model them separately |
| `answer_given` (typed text / ASR transcript), `correct` (bool), `hint_used` | Lets you derive the grade automatically for typed or MC answers; supports error analysis |
| `client_id`, `app_version` | Sync conflicts, debugging |

**Pitfalls.**
- Editing card content resets what the card measures, so version notes and flag "major edit" events.
- Treat sibling cards (e.g. two directions of one note) as related items and bury one while the other is due.
- Don't let gamified "cram" sessions pollute the revlog.
- Auto-grading from MC answers inflates "Good" ratings: recognition is easier than recall.
- The fixed 4-button scale confuses users; "Hard" is often misused to mean "failed".
- Huge review backlogs make users quit, so offer load-balancing and "Easy days".

## 2. Retrieval Practice, Testing Effect, Desirable Difficulties, Generation

**What it is.**
- **Retrieval practice / testing effect:** pulling information out of memory strengthens it more than restudying it (Roediger & Karpicke 2006).
- **Desirable difficulties** (Bjork 1994): spacing, interleaving, variation and generation slow down performance during practice but improve long-term retention.
- **Generation effect** (Slamecka & Graf 1978; Bertsch et al. 2007 meta-analysis): material you produce yourself is remembered better than material you only read.

**Evidence: high.**
- Dunlosky et al. 2013 rated practice testing "high utility".
- Meta-analyses: Rowland 2014 (g ≈ 0.50); Adesope, Trevisan & Sundararajan 2017 (g ≈ 0.61).
- Receptive vs productive: transfer-appropriate processing (Morris, Bransford & Franks 1977).
  - Productive (L1→L2) recall builds productive knowledge best; receptive builds receptive (Griffin & Harley 1996; Webb 2009).
  - Productive recall is harder but transfers better to receptive than the reverse.
- Feedback after retrieval improves the effect (Butler & Roediger 2008).
- Typing vs recognition: recall tasks beat recognition (MC) for durable learning. MC can teach lures as if they were correct (Roediger & Marsh 2005).

**Product implications.**
- Default to recall formats: type the answer, speak it, or reveal-and-self-grade. Use MC only for brand-new items or scaffolding.
- Card templates that generate both directions, with **separate scheduling** for each.
- Progressive scaffolding: MC, then word bank, then typed with hints, then free typed.
- Typo-tolerant typed answers (Levenshtein distance, accent-insensitive mode with a warning, alternate accepted answers maintained by contributors).
- Always give immediate corrective feedback after a retrieval attempt.
- "Attempt before reveal" lesson design: pre-questions and prediction prompts before explanations.

**Pitfalls.**
- Too much difficulty early on leads to failure and drop-out. Aim for success rates around 80–90%.
- Learners prefer rereading because fluency *feels* like learning (Kornell & Bjork 2008 metacognitive illusion), so the UI should show retention data to counter that feeling.
- Overly strict typing (diacritics, synonyms) frustrates users.

## 3. Interleaving vs Blocking; Varied Practice

**What it is.** Interleaving mixes item types or categories within a session; blocking practises one type at a time. Varied practice changes the context and format of the same item.

**Evidence: moderate.**
- Rohrer & Taylor 2007 (maths); Kornell & Bjork 2008 (painting styles).
- Brunmair & Richter 2019 meta-analysis: overall g ≈ 0.42. Strongest when categories are confusable and similar. Weak or **negative** for word lists and expository text.
- In L2:
  - Pan et al. 2019: interleaving Spanish verb conjugations helped.
  - Nakata & Suzuki 2019: interleaved grammar practice helped on delayed tests.
  - Contextual variability for vocabulary is supported, but findings are mixed.
- Approach: block first, then interleave (this is consistent with skill-acquisition theory).

**Product implications.**
- New grammar is introduced in a blocked lesson. Review sessions then interleave confusable contrasts: ser/estar, aspect pairs, case endings, tones.
- "Contrast sets" as a first-class content object that course authors can tag.
- Cards that sample from several example sentences or audio speakers, so each review looks slightly different.

**Pitfalls.**
- Interleaving lowers in-session accuracy, so learners may see it as "harder = worse". Explain why it's being used.
- Don't interleave unrelated material just to have variety.

## 4. Comprehensible Input, Extensive Reading/Listening, Coverage Thresholds, Sentence Mining

**What it is.**
- Krashen's Input Hypothesis (1982, 1985): acquisition comes from understanding messages slightly beyond your current level ("i+1").
- **Extensive reading/listening:** large volumes of easy, enjoyable material.
- **Graded readers:** texts written to controlled vocabulary levels.
- **Sentence mining:** collecting sentences from input that contain exactly one unknown item and turning them into cards. MorphMan (an Anki add-on) automated this "i+1" selection by morphological analysis.

**Evidence.**
- *Krashen's strong claims (input is sufficient; explicit learning doesn't become acquisition) are weakly supported and not falsifiable as stated.* Critiques: McLaughlin 1987; Gregg 1984.
- *The core insight that large amounts of comprehensible input are necessary is strongly supported.*
- Extensive reading meta-analyses: Nakanishi 2015 (d ≈ 0.46–0.71); Jeon & Day 2016.
- Coverage thresholds:
  - Laufer 1989: 95% of words known for minimal comprehension.
  - Hu & Nation 2000: 98% for adequate unassisted comprehension of fiction.
  - Laufer & Ravenhorst-Kalovski 2010: 95% ≈ 4–5k word families (minimal); 98% ≈ 8k (optimal).
  - Nation 2006: 8–9k families for written text, 6–7k for spoken. Webb & Rodgers 2009: TV and films need roughly 3k families for 95% coverage and 7–10k for 98%.
- Incidental vocabulary learning from reading:
  - Real but slow: roughly 10+ encounters are needed (Webb 2007; Waring & Takaki 2003).
  - Uchihara, Webb & Yanagisawa 2019 meta-analysis: encounter frequency correlates with learning at r ≈ .34.
- Captions/subtitles help listening comprehension and vocabulary (Montero Perez, Van den Noortgate & Desmet 2013 meta-analysis).

**Product implications.**
- A **known-word model** per user, using lemmas or morphemes. Sources: SRS state, words marked known, and words looked up.
- Every text in the library gets a **coverage percentage** badge: green ≥98%, yellow 95–98%, red below that.
- An i+1 sentence picker for mining. It needs a tokenizer/lemmatizer per language, supplied as a plugin (spaCy, Stanza, UDPipe, HFST/Apertium morphological analysers for minority languages).
- Reader with tap-to-gloss, one-click "add to deck" carrying the sentence context and audio timestamp, plus a toggle between L2 subtitles and dual subtitles.
- Community-contributed graded readers, levelled automatically against frequency bands, with CEFR tags.

**Pitfalls.**
- Lemmatizers are poor or missing for many minority languages and agglutinative morphology. Fall back to surface forms or contributor-supplied word lists.
- Coverage of words is not comprehension: idioms, multi-word expressions and proper nouns distort the number.
- Copyright of imported media. Store user imports locally, and only share openly licensed material.

## 5. Output, Interaction, Noticing, Corrective Feedback

**What it is.**
- **Output Hypothesis** (Swain 1985, 1995): producing language forces learners to notice gaps, test hypotheses and reflect on language form.
- **Interaction Hypothesis** (Long 1981, 1996): negotiation for meaning makes input comprehensible and draws attention to form.
- **Noticing Hypothesis** (Schmidt 1990): input becomes intake only when it is consciously noticed.
- **Corrective feedback (CF) types** (Lyster & Ranta 1997): explicit correction, recasts, clarification requests, metalinguistic feedback, elicitation, repetition. The last four are "prompts", which push the learner to self-correct.

**Evidence: moderate to high.**
- Interaction: Mackey & Goo 2007 meta-analysis (positive, especially delayed effects).
- CF overall:
  - Russell & Spada 2006; Li 2010 (d ≈ 0.61); Lyster & Saito 2010.
  - Prompts tend to beat recasts for uptake and grammar development.
  - Recasts are the most common type in classrooms but the least noticed.
  - Explicit CF > implicit CF on most measures.
- Noticing: the strong "conscious awareness is required" version is debated (Tomlin & Villa 1994; Truscott). Attention-drawing techniques do help.
  - Input enhancement such as bolding: small effects (Lee & Huang 2008).

**Product implications.**
- Free-production exercises: write or speak a sentence that uses a target structure, then get peer or automated feedback.
- **Feedback UI that prefers prompts:**
  - First: "Check the verb ending" (metalinguistic hint) or highlight the error span (elicitation).
  - Only after a second miss: show the correction (explicit).
  - Tag the feedback type in the data so that type can be learned per user later.
- Peer-correction posts show inline diffs and an optional rule link (a "theory node", see §7).
- LLM conversation partners as a plugin, with configurable CF style, optional and clearly labelled (see §12 risks).

**Pitfalls.**
- Over-correcting raises anxiety; let users choose a "focus" (e.g. "only correct past tense").
- Automated grammar checking for low-resource languages is unreliable.

## 6. Vocabulary Acquisition

**What it is and evidence.**
- **Frequency lists.** Learn high-frequency words first: the top ~2–3k families cover roughly 80–90% of ordinary text (Nation 2013, *Learning Vocabulary in Another Language*). Evidence: high (corpus fact).
- **Word families** (Bauer & Nation 1993). Count derivations as one unit. For L2 beginners, lemma or "flemma" counting is more realistic (Brezina & Gablasova 2015; Webb's recent work).
- **Collocations / lexical chunks.** Lewis 1993 Lexical Approach; Wray 2002 on formulaic sequences. Chunks improve fluency and how native-like learners sound (Boers et al. 2006). Evidence: moderate. Lewis's approach as a full method has little empirical testing.
- **Involvement Load Hypothesis** (Laufer & Hulstijn 2001). Retention depends on *need*, *search* and *evaluation*. Tasks with higher load (e.g. writing a sentence with the word) beat glossed reading. Evidence: moderate, partially supported (Yanagisawa & Webb 2021 meta-analysis: the components contribute unequally; *evaluation* matters most).
- **Contextual examples.** Multiple varied contexts help depth of knowledge. Evidence: moderate.
- **Cognates.** Learned faster (de Groot & Keijzer 2000). False friends need explicit flags. Evidence: high for the speed advantage.
- **Keyword mnemonics** (Atkinson & Raugh 1975). Strong immediate effects, but less durable over time (Wang, Thomas & Ouellette 1992). Dunlosky et al. 2013 rated it "low utility" overall. Evidence: moderate for short-term, low for long-term.
- **Dual coding** (Paivio 1971/1986; Mayer multimedia principles). Images help concrete words. But Carpenter & Olson 2012 found pictures can *hurt* L2 word learning through overconfidence unless learners are warned. Evidence: moderate.

**Product implications.**
- Every course is anchored to a frequency list per language; contributors can import corpus frequency lists (e.g. OpenSubtitles, Wikipedia, Leipzig Corpora).
- Note model: lemma → forms → senses → collocations → example sentences → audio → image → etymology/cognate note → user mnemonic field.
- "Chunk cards" as first-class items (multi-word expressions).
- Auto-flag cognates and false friends relative to the learner's L1 (via plugin).
- Personal mnemonic field, shared optionally with vote-ranking (the old Memrise "mems" model was popular).
- Images are optional; prefer learner-chosen images.
- Task templates with high involvement load: "write your own sentence", which feeds peer review.

**Pitfalls.**
- Frequency lists drawn from subtitles or Wikipedia are skewed by domain.
- Small languages may have no corpus at all, so allow curated lists.
- Polysemy: schedule senses separately when they are distinct.

## 7. Grammar Instruction

**What it is and evidence.**
- **Explicit vs implicit instruction.**
  - Norris & Ortega 2000 meta-analysis: instruction works (d ≈ 0.96), and explicit > implicit.
  - Confirmed by Spada & Tomita 2010 and Goo et al. 2015.
  - Caveat: outcome tests often favour explicit knowledge, and spontaneous-use measures show smaller effects.
  - Evidence: high that explicit plus practice helps.
- **Skill Acquisition Theory** (DeKeyser 1998, 2007, after Anderson's ACT-R): knowledge moves from declarative to procedural to automatic through meaningful, *skill-specific* practice. Comprehension and production practice don't fully transfer to each other. Evidence: moderate to high.
- **Processing Instruction** (VanPatten 1996, 2004): explicit info plus structured input activities that stop learners relying on default strategies (e.g. treating the first noun as the subject). Meta-analyses (Shintani 2015 and others) show gains in comprehension and some in production. Evidence: moderate.
- **Cloze deletion.** Retrieval within context. Good for morphology and collocations. Evidence: moderate (testing-effect logic). Clozemaster's popularity shows demand but is not evidence.
- **Sentence transformation drills** (e.g. present→past, active→passive). Mechanical drills on their own transfer poorly (DeKeyser). They work better when meaning-based (Wong & VanPatten 2003 critique of drills). Evidence: low to moderate.

**Product implications.**
- **Navigation between theory and practice.** Grammar "theory nodes" form a graph of concise explanations. Every exercise or card links to the node(s) it practises, and every node links to its practice set. This is a significant gap in competitors (see §14).
- Lesson pattern: explanation (short) → structured input (interpret/choose meaning) → controlled production (cloze, transformation) → meaningful production (free sentence) → interleaved SRS review.
- Grammar items are schedulable too: FSRS can schedule "grammar-point" cards generated from many example sentences.
- Contributors write explanations in markdown, versioned with diffs, and can localise them into many L1s.

**Pitfalls.**
- Walls of grammar text: keep explanations short and expandable.
- Drills without meaning.
- Pedagogical grammars are scarce for minority languages, so let community experts author them with citations.

## 8. Pronunciation

**What it is and evidence.**
- **HVPT** (Logan, Lively & Pisoni 1991; Bradlow et al. 1997). Learners identify contrasts spoken by many talkers in many phonetic contexts and get immediate feedback.
  - Thomson 2018 (*J. Second Language Pronunciation* 4(2)) synthesised 32 studies: robust, durable perception gains that transfer to production.
  - Sakai & Moorman 2018 meta-analysis: perception training improves production.
  - Evidence: **high**.
  - Cost: ~5–8 talkers and audio for many words per contrast.
- **Minimal pairs.** The classic stimulus for HVPT identification and discrimination tasks. Evidence: high (as part of HVPT).
- **Pronunciation instruction overall:** Lee, Jang & Plonsky 2015 meta-analysis (d ≈ 0.89); Saito & Plonsky 2019.
- **Shadowing.** Repeating audio with a slight delay. Evidence: moderate, mainly for listening and prosody (Hamada 2016; Kadota 2019). Few RCTs.
- **Visual feedback.**
  - Pitch contours help intonation and tone (Hardison 2004; Chun et al. 2015 for Mandarin tones).
  - Vowel formant (F1/F2) plots and spectrograms help vowels (Olson 2014; Offerman & Olson 2016).
  - Evidence: moderate.
- **Articulatory visualisation** (IPA vowel trapezoid, sagittal diagrams, animations). Helpful for awareness. Ultrasound biofeedback has good small-n evidence (Gick et al. 2008). Static diagrams: low to moderate.
- **Automatic pronunciation assessment.**
  - Goodness of Pronunciation (GOP; Witt & Young 2000) uses forced alignment plus phone posteriors.
  - Modern options:
    - wav2vec2/XLS-R phoneme recognisers (Baevski et al. 2020).
    - "wav2vec2-xlsr-53-espeak-cv-ft" for zero-shot cross-lingual phoneme recognition (Xu, Baevski & Auli 2021).
    - Allosaurus, a universal phone recogniser (Li et al. 2020).
    - Montreal Forced Aligner.
    - Meta's MMS (Pratap et al. 2023): ASR for ~1,100 languages.
  - Evidence: moderate for CAPT benefits. Phone-level accuracy is limited, especially for languages unseen in training and for accented speech.
- **Articulatory synthesis.**
  - VocalTractLab (Birkholz) is a high-quality 3D vocal tract model, but research-grade and complex.
  - Pink Trombone (Neil Thapen) is a 2D tube model in the browser (MIT licence). Fun and intuitive for vowels; crude for consonants.
  - *Feasibility:* good as an interactive "explore the mouth" toy and for showing tongue position for vowels. Mapping a learner's recording to articulator positions (acoustic-to-articulatory inversion) is still a research problem and not reliable.
  - Evidence of learning benefit: **low or untested**.

**Product implications.**
- An HVPT module generated from community recordings (Common Voice, Forvo-style uploads, a Lingua Libre integration). Contributors define contrast sets and the module needs ≥4–6 speakers per contrast.
- Record-and-compare: the learner's waveform/pitch overlaid on a native model, with DTW alignment, using Praat-like analysis in WASM.
- Tone-language pitch tracker (YIN/pYIN).
- Phoneme inventory pages per language: IPA chart with audio, sagittal SVGs, plus an optional Pink Trombone widget.
- GOP-style scoring as a plugin, shown as "confidence", not a grade.
- Shadowing mode with adjustable delay and speed.

**Pitfalls.**
- ASR scores are biased against accents and unsupported languages. Present them as hints, with an opt-out.
- Too few talkers undermines HVPT, which works *because* of variability.
- Spectrograms confuse non-experts unless they get a guided tutorial.
- Aim for intelligibility, not native-likeness (Munro & Derwing 1995).

## 9. Listening

**What it is and evidence.**
- **Dictation and transcription.** Bottom-up decoding practice (Field 2008, *Listening in the Language Classroom*). Dictogloss (Wajnryb 1990) combines it with output. Evidence: moderate.
- **Slowed audio and learner speed control.** Helps comprehension (Zhao 1997). Time-stretching is better than naive slowing. Evidence: moderate.
- **Segmentation practice.** Training learners to find word boundaries in connected speech: liaison, elision, reduced forms (Field; Cutler on segmentation). Evidence: moderate.
- **Metacognitive listening instruction** (Vandergrift & Tafaghodtari 2010; Vandergrift & Goh 2012). Evidence: moderate.

**Product implications.**
- Media player with sentence-level looping, A–B repeat, 0.5–1.0× pitch-preserving speed control, hidden transcript, and a dictation mode with word-level diffing.
- "Transcribe then reveal" exercises generated from any timestamped audio and transcript (Common Voice clips, Tatoeba audio, contributed podcasts).
- Connected-speech annotations (reduced forms) as a content layer.
- Forced alignment plugin to create timestamps.

**Pitfalls.**
- Over-reliance on slowed speech. Encourage moving back up to 1.0×.
- TTS audio is not enough for listening practice. Prefer human recordings, and label TTS clearly.

## 10. Motivation, Habit, Gamification, Metacognition

**What it is and evidence.**
- **Self-Determination Theory** (Deci & Ryan 1985, 2000): intrinsic motivation needs autonomy, competence and relatedness. Dörnyei's L2 Motivational Self System (2005, 2009) adds the "ideal L2 self". Evidence: high as a framework.
- **Gamification.**
  - Hamari, Koivisto & Sarsa 2014 review: positive but context-dependent.
  - Sailer & Homner 2020 meta-analysis: g ≈ 0.49 cognitive, 0.36 motivational, 0.25 behavioural. Effects are less stable in high-rigour studies.
  - Overjustification risk: Deci, Koestner & Ryan 1999 meta-analysis found tangible, expected rewards reduce intrinsic motivation.
  - Duolingo:
    - Its streaks and leagues drive retention. Its own studies (Vesselinov & Grego 2012; Jiang et al. 2021, *Foreign Language Annals*) report reading and listening outcomes comparable to university semesters, but those studies are company-funded.
    - Independent work: Loewen et al. 2019 found modest gains and high variability.
    - Common critiques: streak anxiety and loss aversion, "streak freeze" monetisation, optimising for the XP metric rather than learning (easy-lesson farming), little speaking or production, removed forums and sentence discussions.
  - Evidence: moderate, with known harms.
- **Goal setting** (Locke & Latham 2002) and **implementation intentions** (Gollwitzer & Sheeran 2006 meta-analysis, d ≈ 0.65). Evidence: high in general psychology.
- **Metacognition and self-regulated learning** (Zimmerman 2002). Strategy instruction in L2: Plonsky 2011 meta-analysis, small to moderate effects. Evidence: moderate.
- **Self-explanation** (Chi et al. 1989; Bisra et al. 2018 meta-analysis, g ≈ 0.55). Dunlosky et al. 2013 rated it "moderate". Evidence: moderate.
- **Note-taking and learning journals.** Generative note-taking helps (Kiewra; the Mueller & Oppenheimer 2014 laptop effect did not replicate well: Urry et al. 2021). Evidence: low to moderate, but users strongly want notes.

**Product implications.**
- Goals expressed as CEFR can-dos or minutes per week, plus an implementation-intention prompt ("When/where will you study?").
- **Gentle, autonomy-respecting gamification:**
  - Weekly goals instead of daily streaks, or streaks with automatic grace days and no punishment framing.
  - Progress shown as *competence* (words known, coverage of a target text, can-dos achieved) rather than XP.
  - Opt-in leaderboards and contribution badges.
- **Personal notes linked to any object** (card, theory node, text passage), Zettelkasten-style backlinks, exportable as markdown.
- Self-explanation prompts after errors ("Why was this wrong?"), saved to an error journal that can become cards.
- A retention dashboard (FSRS true-retention stats), which corrects the illusion of competence.

**Pitfalls.**
- Dark patterns (guilt notifications, loss framing).
- Metrics that reward volume over learning.
- Note features that become dumping grounds; offer templates.

## 11. Community and Social Learning

**What it is and evidence.**
- **Tandem exchange.** Reciprocity plus learner autonomy (Brammerts 1996; O'Rourke 2005 on eTandem). Evidence: moderate (mostly qualitative).
- **Peer correction** (Lang-8 → HiNative, LangCorrect, Busuu's community feedback). Peer feedback in L2 writing has positive effects (Yu & Lee 2016 review). Quality varies.
- **Crowdsourcing quality.**
  - Wikipedia accuracy was comparable to Britannica in a sample (Giles 2005, *Nature*).
  - Wiktionary is broad but uneven (Meyer & Gurevych 2012).
  - Tatoeba has millions of sentences (CC-BY), but many are unverified, there are translation chains and errors, and it skews toward a few languages.
  - Mozilla Common Voice: CC0, 100+ languages, with community validation (2 up-votes).
  - Forvo: one word, many speakers. Useful for HVPT, but restrictively licensed.
  - Lingua Libre (Wikimedia): CC-BY-SA word recordings, strong in minority languages.
- **Reputation systems.** StackOverflow's reputation gates privileges. Badges steer behaviour (Anderson et al. 2013, WWW, "Steering user behavior with badges"). Gaming and gatekeeping hostility to newcomers are known problems.

**Product implications.**
- A GitHub-style content model: courses, decks and theory nodes are versioned repositories with forks, pull requests/suggested edits, diffs, reviewers, maintainers and changelogs.
- Per-item quality signals: native-speaker verification, number of reviewers, error reports, "sentence owner" (like Tatoeba), and a provenance and licence field on every asset.
- Reputation per language, earned through accepted edits and validated corrections. It gates moderation rights; avoid public "karma" contests.
- Peer correction feed (write → natives correct with inline diffs → learner accepts → becomes cards).
- Tandem matching based on CEFR levels and time zones.
- Import/sync connectors for Tatoeba, Common Voice, Lingua Libre and Wiktionary (via kaikki.org extracts).

**Pitfalls.**
- Licence mixing (CC-BY-SA viral clauses vs CC0 vs proprietary). Pick a default content licence early: CC-BY-SA 4.0 or CC0.
- Spam and vandalism; trolls in small communities.
- A small number of native speakers for minority languages carry a lot of work and burn out, so recognise them and don't over-ask.
- Moderation of tandem/chat (safety, minors).

## 12. Low-Resource and Minority Languages

**Challenges.**
- **Data scarcity.** Joshi et al. 2020 (ACL) put languages into classes 0–5; most of the world's ~7,000 languages are "left-behinds".
- **Tooling gaps.** No tokenizers, lemmatizers or spellcheckers; poor or absent TTS and ASR.
- **Dialect variation**, sometimes with no standard (Arabic diglossia, Sámi languages, Quechua varieties).
- **Multiple orthographies and scripts.** Serbian Cyrillic/Latin; Kurdish in three scripts; Romanised vs native scripts; spelling reforms; Unicode normalisation (NFC/NFD), keyboard availability.
- **Community sovereignty.** Some Indigenous communities restrict sacred or culturally sensitive content. CARE Principles for Indigenous Data Governance (Carroll et al. 2020). Bird 2020, "Decolonising speech and language technology".

**Existing efforts.**
- Tatoeba; Mozilla Common Voice; Lingua Libre; Wiktionary.
- FirstVoices (First Peoples' Cultural Council, BC): community-controlled dictionaries, keyboards and apps for 60+ Indigenous languages, with access controls.
- Apertium (rule-based MT and morphology); Giellatekno/Divvun (Sámi and other Uralic tools, built on HFST).
- Masakhane (African NLP); Meta NLLB-200 (NLLB Team 2022) and MMS (Pratap et al. 2023).
- Duolingo's volunteer-made courses: Hawaiian, Navajo, Irish, Welsh, Yiddish, Esperanto, High Valyrian. Duolingo ended its volunteer contributor program around 2021 and moved toward AI-generated content (contractor cuts in 2024). Those communities are a potential audience.
- LibreLingo: an open-source Duolingo-like app. A precedent, though its development has been slow.

**LLMs on low-resource languages.**
- Performance drops sharply with resource level. Robinson et al. 2023 ("ChatGPT MT: Competitive for High- but not Low-Resource Languages").
- Hallucinations, wrong-language output and code-switching into a related high-resource language (e.g. answering in Spanish for Asturian, or Indonesian for Javanese). Guerreiro et al. 2023 on MT hallucinations, which are more frequent in low-resource settings.
- LLMs invent "plausible" grammar rules and fake etymologies, and may flatten dialects into an invented standard.

**Product implications.**
- **Plugin architecture per language:** tokenizer, lemmatizer, transliterator, TTS, ASR, keyboard, sort order and phonology. Every plugin is optional, with graceful degradation (surface-form matching, recorded-audio only).
- **Variety as a first-class dimension:** each item has a `variety/dialect` tag and a `script` tag; transliteration between scripts can be automatic.
- On-screen keyboards / IME definitions contributed per language.
- **Configurable access levels** (public, community-only, private) for culturally sensitive material, plus a community-governance option.
- **AI content policy:**
  - AI-generated items carry a visible "unverified-AI" badge until a native speaker approves them.
  - Never auto-publish AI content to Tier 0–2 languages.
  - LLMs are best used for structure (templating, formatting, explaining L1-side concepts), not as an L2 authority.

**Pitfalls.**
- Extractive data practices.
- Treating one dialect as "correct".
- Bootstrapping with machine-translated content that then pollutes training data and learner input.

## 13. CEFR Can-Do Descriptors as a Backbone

**What it is.** Common European Framework of Reference (Council of Europe 2001; Companion Volume 2020, which added mediation, online interaction, a revised phonology scale and Pre-A1). It sets levels A1–C2 with "can-do" statements across reception, production, interaction and mediation. Reference Level Descriptions (e.g. Profile Deutsch, Plan curricular del Instituto Cervantes, English Vocabulary Profile/English Grammar Profile) map levels to specific language.

**Evidence.** Strong as a widely adopted, validated *scaling* framework (North 2000). It is not a learning method, and the Council of Europe explicitly says it isn't a syllabus. Level-to-vocabulary mappings are approximate: Milton 2010 estimated ~1,500–2,500 words at A2–B1 and 3,250–3,750 at B2. ACTFL is the US alternative.

**Product implications.**
- Course trees tagged with can-dos.
- Progress is shown as can-dos "evidenced": tied to completed tasks, peer-verified speaking and writing, and a vocabulary-size estimate.
- Self-assessment checklists (from the European Language Portfolio).
- Cross-course comparability, so a Breton A2 means roughly the same as a Spanish A2.

**Pitfalls.**
- Inflated levels from gamified progress. Distinguish "covered" from "demonstrated".
- Some can-dos don't fit minority-language contexts (e.g. "buying train tickets" in a language mostly used at home). Allow community-defined additional descriptors.

## 14. Competitor Gap Analysis

| Product | Strengths | Weaknesses (relevant to our design) |
|---|---|---|
| **Duolingo** | Engagement and habit engineering, polish, free tier, ~40 languages including some minority ones (from the old volunteer era) | Shallow explicit grammar (Tips are limited); forums and sentence discussions removed in 2022; no user content or notes; volunteer program ended, shift to AI content; streak anxiety; weak production; progress is not CEFR-meaningful |
| **Babbel** | Good structured, dialogue-based lessons with clear grammar notes; built-in review; CEFR-ish | ~14 languages, closed content, no community, limited SRS control, no notes, weak input library |
| **Anki** | Best-in-class SRS (FSRS), open source, add-ons, shared decks, full control | No curriculum or theory layer; steep UX; shared decks have no versioning or PR workflow, so quality varies; no social features |
| **Memrise** | Historically: huge user-made course library and mnemonics ("mems"), native-speaker video clips | Removed community courses (moved to a separate archive site, Mar 2024) and forums (2023); now a narrower official catalogue plus AI chat |
| **LingQ** | Input-centric reader, import anything, known-word counts, many languages | Little structure or grammar, weak SRS, cluttered UX, subscription required for many features |
| **Clozemaster** | Cloze practice from Tatoeba sentences in 50+ languages including small ones; frequency-ordered | Sentence quality issues, almost no explanations, poor link between theory and practice, gamified volume over depth |
| **Busuu** | CEFR-aligned courses plus **community peer correction** by native speakers | Limited languages (~14), corrections vary in quality, no user-generated courses |
| **Lingvist** | Data-driven frequency vocabulary through adaptive cloze; vocabulary-size tracking | Few languages, vocabulary-heavy, minimal grammar or community |
| **Language Reactor** | Dual subtitles on Netflix/YouTube, dictionary popups, export to Anki | Not a curriculum; depends on platform terms of service; no community content |
| **Mango Languages** | 70+ languages including less common ones, culture notes, library and institutional distribution | Shallow depth, limited SRS, no user content |

**Combined gap.** No product combines: (a) structured CEFR courses, (b) an explicit theory graph linked both ways to practice, (c) FSRS with open revlogs, (d) an input library with coverage-based i+1 selection, (e) versioned community contribution with forks and PRs, (f) personal linked notes, and (g) first-class support for dialects, scripts and missing tooling in small languages.

## 15. Recommended Features Ranked by Evidence × Impact

| # | Feature | Technique(s) | Evidence | Effort | Phase |
|---|---|---|---|---|---|
| 1 | FSRS-6 scheduler (pluggable; SM-2/Leitner as alternatives) with desired-retention setting | Spacing (Cepeda 2006; Kim & Webb 2022; Ye et al.) | High | M | MVP |
| 2 | Complete append-only revlog schema (§1 table) and data export | Enables FSRS optimisation and research | High (prerequisite) | S | MVP |
| 3 | Recall-first card types: typed (fuzzy matching), audio, cloze; both directions with separate scheduling | Testing effect, transfer-appropriate processing | High | M | MVP |
| 4 | Immediate feedback after every attempt, prompt-first then explicit | Feedback (Butler & Roediger); CF (Lyster & Ranta; Li 2010) | High | S | MVP |
| 5 | Structured course tree tagged with CEFR can-dos; "covered" vs "demonstrated" progress | CEFR; explicit instruction | Med–High | M | MVP |
| 6 | Grammar theory nodes ↔ exercises/cards linked both ways | Explicit instruction (Norris & Ortega), skill acquisition (DeKeyser) | High | M | MVP |
| 7 | Versioned content repos: suggested edits/PRs, diffs, maintainers, licence and provenance per asset | Crowdsourcing quality | Med | L | MVP (basic) → v1 (forks) |
| 8 | Language/variety/script as first-class tags; Unicode normalisation; custom keyboards | Low-resource needs | Med (practical necessity) | M | MVP |
| 9 | Frequency-anchored vocabulary note model (lemma, forms, senses, chunks, examples, audio) | Nation; Lewis; Webb | High | M | MVP |
| 10 | Personal notes attachable to any object, with backlinks and markdown export | Metacognition, generative note-taking | Low–Med (high user demand) | S–M | MVP |
| 11 | Per-user FSRS parameter optimisation and retention dashboard | FSRS; calibrating metacognition | High (predictive) | M | v1 |
| 12 | Interleaved review sessions plus author-defined contrast sets | Interleaving (Brunmair & Richter; Pan et al.) | Med | S | v1 |
| 13 | Reader/player: tap-to-gloss, known-word model, coverage % badges, mine-to-deck with context | Comprehensible input; 95–98% coverage (Hu & Nation; Laufer) | High (coverage), Med (method) | L | v1 |
| 14 | Listening tools: sentence loop, pitch-preserving speed control, dictation with diff | Field; Zhao 1997; captions meta-analysis | Med | M | v1 |
| 15 | HVPT minimal-pair trainer generated from multi-speaker community audio | HVPT (Thomson 2018; Sakai & Moorman 2018) | High | M | v1 |
| 16 | Peer-correction feed (write/speak → native corrections → cards) and per-language reputation | Output (Swain), interaction (Long), CF | Med–High | M–L | v1 |
| 17 | Language plugin API (tokenizer, lemmatizer, TTS, ASR, transliteration) with graceful fallback | Low-resource enablement | Med (enabler) | L | v1 |
| 18 | Weekly goals, implementation-intention prompts, gentle streaks, competence-based progress, opt-in leaderboards | SDT, goal setting, gamification evidence | Med | S | v1 |
| 19 | Error journal plus self-explanation prompts that turn into cards | Self-explanation (Chi; Bisra 2018), noticing | Med | S | v1 |
| 20 | Connectors: Tatoeba, Common Voice, Lingua Libre, Wiktionary (kaikki), Anki .apkg import/export | Crowdsourced corpora; network effects | Med | M | v1 |
| 21 | i+1 sentence selection across the corpus (MorphMan-style) | Comprehensible input, noticing | Med | M | v1/later |
| 22 | Pitch/formant visual feedback and record-and-compare (DTW overlay) | Hardison 2004; Olson 2014 | Med | M | later |
| 23 | Automatic pronunciation scoring plugin (wav2vec2/Allosaurus/MMS + GOP), shown as a hint | CAPT | Low–Med (accuracy limits) | L | later |
| 24 | Phoneme inventory pages (IPA chart, sagittal SVG, audio) | Articulatory awareness | Low–Med | S | v1 |
| 25 | Shadowing mode | Shadowing (Hamada) | Low–Med | S | later |
| 26 | Community graded-reader authoring with automatic levelling | Extensive reading (Nakanishi 2015) | High (for extensive reading) | M | later |
| 27 | Tandem matching and moderated chat | Tandem, interaction | Med | L | later |
| 28 | Shared mnemonics ("mems") with voting; optional images (with overconfidence warning) | Keyword method, dual coding | Low–Med | S | later |
| 29 | LLM tutor/conversation plugin with "unverified-AI" labelling; disabled by default for low-resource tiers | Interaction (with hallucination risk) | Low (for low-resource languages) | M | later |
| 30 | Articulatory synthesis toy (Pink Trombone-style vowel explorer) | Visualisation | Low/untested | S–M | later |
| 31 | Access-controlled community spaces for culturally sensitive content (CARE principles) | Indigenous data sovereignty | N/A (ethical requirement) | M | v1 for partner communities |

**Top design principles from the evidence:**
- Store the revlog from day one.
- Default to recall over recognition.
- Link theory and practice both ways.
- Measure progress as demonstrated competence, not XP.
- Treat dialect and script as data, not noise.
- Never let unverified AI content reach low-resource learners unlabelled.
