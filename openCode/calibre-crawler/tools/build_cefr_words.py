"""Build js/cefr-words.json from ENGLISH_CERF_WORDS.csv.

Rules:
- one entry per lowercase headword;
- a word that appears more than once gets its easiest CEFR level;
- forms split by "/" (for example behavior/behaviour) are all included;
- every word gets one short meaning.

Meanings come from an earlier js/cefr-words.json, js/word-info.js, the
dictionary cache, then Datamuse. A small number of misses are filled from
dictionaryapi.dev. Run from the calibre-crawler folder:
    python tools/build_cefr_words.py
"""
import ast
import csv
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CSV_PATH = ROOT / "myResources" / "Vocab" / "ENGLISH_CERF_WORDS.csv"
OLD_JS = ROOT / "js" / "word-info.js"
OUT = ROOT / "js" / "cefr-words.json"
DICT_CACHE = ROOT / "user" / "dict-cache.json"

LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"]
LEVEL_NUM = {k: i + 1 for i, k in enumerate(LEVELS)}
MAX_MEANING = 72

# A few phrases have no entry in Datamuse or dictionaryapi.dev.
EXTRA_MEANINGS = {
    "'re": "Short form of are",
    "according to": "As stated or shown by",
    "apt to": "Likely to",
    "check-in counter": "Desk where guests register",
    "check-in desk": "Desk where guests register",
    "cyberaddict": "Person addicted to the internet",
    "cyberschool": "School that teaches online",
    "glory in": "Take great pride in",
    "instead of": "In place of",
    "net surfer": "Person who browses the internet",
    "netsurfer": "Person who browses the internet",
    "pertain to": "Relate to",
    "well-organised": "Arranged in a good order",
    "well-organized": "Arranged in a good order",
    "wornout": "Very tired; damaged by use",
}

# The automatic dictionary sources give poor first senses for many common
# function words and homographs (for example may = the month, bank = sloping
# land, mean = statistical average). These short learner meanings override them.
OVERRIDES = {
    "a": "Used before a singular noun",
    "an": "Used before a vowel sound",
    "and": "Used to join words or ideas",
    "the": "Used before a known noun",
    "be": "To exist or to have a quality",
    "is": "Form of be: he, she or it is",
    "are": "Form of be: you, we or they are",
    "was": "Past form of be (I, he, she, it)",
    "were": "Past form of be (you, we, they)",
    "am": "Form of be: I am",
    "do": "To perform an action",
    "does": "Form of do: he, she or it does",
    "did": "Past form of do",
    "have": "To own or hold",
    "has": "Form of have: he, she or it has",
    "had": "Past form of have",
    "can": "To be able to",
    "could": "Past form of can; was able to",
    "will": "Used to talk about the future",
    "would": "Past form of will; used in polite requests",
    "shall": "Used to make an offer or suggestion",
    "should": "Used to give advice or say what is right",
    "may": "Used to ask for or give permission",
    "might": "Used to say something is possible",
    "must": "Used to say something is necessary",
    "of": "Belonging to or connected with",
    "to": "In the direction of; used before a verb",
    "in": "Inside a place or thing",
    "on": "Touching the top or surface of",
    "at": "In or near a place or time",
    "for": "Meant for; because of",
    "with": "Together with; having",
    "from": "Starting at a place or time",
    "by": "Near; done by a person",
    "as": "In the same way; like",
    "or": "Used to connect choices",
    "but": "Used to connect contrasting ideas",
    "if": "Used to say a condition",
    "so": "For that reason; to this degree",
    "not": "Used to make a negative",
    "no": "Not any; the opposite of yes",
    "yes": "Used to agree or say it is true",
    "this": "The person or thing near you",
    "that": "The person or thing over there",
    "these": "Plural of this",
    "those": "Plural of that",
    "it": "The thing already mentioned",
    "he": "A male person already mentioned",
    "she": "A female person already mentioned",
    "they": "People or things already mentioned",
    "we": "The speaker and others",
    "you": "The person or people spoken to",
    "i": "The person speaking",
    "my": "Belonging to me",
    "your": "Belonging to you",
    "his": "Belonging to him",
    "her": "Belonging to her",
    "its": "Belonging to it",
    "our": "Belonging to us",
    "their": "Belonging to them",
    "me": "The person speaking, as an object",
    "him": "A male person, as an object",
    "them": "People or things, as an object",
    "us": "The speaker and others, as an object",
    "who": "Which person",
    "what": "Which thing",
    "which": "Which one of a group",
    "when": "At what time",
    "where": "In or at what place",
    "why": "For what reason",
    "how": "In what way",
    "all": "Every one or the whole of",
    "some": "A number or amount of",
    "any": "One or more; no matter which",
    "many": "A large number of",
    "much": "A large amount of",
    "more": "A larger amount or number",
    "most": "The largest amount or number",
    "other": "Different from the one mentioned",
    "one": "The number 1",
    "two": "The number 2",
    "three": "The number 3",
    "there": "In or at that place",
    "here": "In or at this place",
    "then": "At that time; next",
    "than": "Used to compare two things",
    "too": "Also; more than is wanted",
    "very": "To a great degree",
    "just": "A moment ago; only",
    "only": "No more than; one and no other",
    "also": "In addition",
    "about": "On the subject of; nearly",
    "after": "Later than; behind",
    "before": "Earlier than; in front of",
    "over": "Above; more than",
    "under": "Below; less than",
    "up": "Toward a higher place",
    "down": "Toward a lower place",
    "out": "Away from the inside",
    "off": "Away; not working",
    "into": "Toward the inside of",
    "onto": "To a position on top of",
    "through": "From one side to the other",
    "during": "All through a period of time",
    "without": "Not having",
    "within": "Inside a place or time",
    "between": "In the middle of two things",
    "among": "Surrounded by a group",
    "against": "In opposition to; touching",
    "because": "For the reason that",
    "while": "During the time that",
    "until": "Up to the time that",
    "since": "From a past time until now",
    "though": "Although; despite the fact that",
    "although": "Despite the fact that",
    "ours": "Belonging to us",
    "theirs": "Belonging to them",
    "few": "A small number of",
    "per": "For each",
    "via": "By way of; through",
    "no one": "Not any person",
    "pence": "Plural of penny",
    "dvd": "Disk that stores video and data",
    "eighteen": "The number 18",
    "thirteen": "The number 13",
    "every": "Each one of a group",
    "good night": "Greeting used when leaving at night",
    "address": "Details of where a person or place is",
    "liter": "Unit of volume equal to 1,000 millilitres",
    "bank": "Place where people keep money",
    "bear": "Large wild animal; to carry or support",
    "bill": "Written list of money owed; a proposed law",
    "bar": "Place that sells drinks; a long piece of material",
    "band": "Group of people or musicians; a thin strip",
    "bat": "Small flying animal; a stick used in games",
    "light": "Something that lets us see; not heavy",
    "like": "To enjoy; similar to",
    "live": "To be alive; happening now",
    "mean": "To intend or show a meaning; unkind",
    "match": "Game between two sides; a small stick that makes fire",
    "matter": "Important; a subject or problem",
    "kind": "Caring; a type of",
    "date": "A day of the month; a meeting with someone",
    "fair": "Treating people equally; a fun event",
    "fan": "Person who likes something; a device that moves air",
    "fit": "Healthy; the right size",
    "fly": "To move through the air; a small insect",
    "head": "Top part of the body; leader",
    "hand": "Part of the arm used to hold things",
    "hold": "To carry or keep; a grip",
    "last": "Final; most recent",
    "lead": "To show the way; to be in front",
    "letter": "Written message; a sign in the alphabet",
    "lie": "To say something untrue; to rest flat",
    "line": "Long thin mark; row of people",
    "long": "Measuring a lot from end to end; for a large time",
    "look": "To turn your eyes to see; appearance",
    "mind": "The part of you that thinks; to care",
    "miss": "To fail to hit or catch; to feel sad about someone",
    "move": "To change place or position",
    "near": "Close to",
    "note": "Short written message; to notice",
    "order": "A request for goods; a neat arrangement",
    "own": "Belonging to you; to have",
    "page": "One side of a book or paper",
    "park": "Public place with trees and grass; to leave a car",
    "part": "A piece of something",
    "pass": "To go by; to succeed in a test",
    "past": "Time before now; beyond a place",
    "pay": "To give money for something",
    "pick": "To choose; to lift with fingers",
    "place": "A position or area",
    "plan": "An idea for what to do",
    "point": "A sharp end; an idea or fact",
    "post": "Letters and packages; to put online",
    "present": "Gift; happening now; to show",
    "press": "To push; newspapers and news media",
    "pretty": "Very attractive; fairly",
    "produce": "To make or grow something",
    "promise": "A statement that you will do something",
    "pull": "To move something toward you",
    "push": "To move something away from you",
    "race": "A contest of speed; a group of people",
    "raise": "To lift; to increase",
    "range": "A set of different things; a distance",
    "rate": "Speed or cost; to judge",
    "read": "To look at words and understand them",
    "ready": "Prepared for something",
    "real": "True or actual",
    "record": "Written information; to store sound or video",
    "remain": "To stay; to be left",
    "report": "A written or spoken account",
    "rest": "To relax; the part that is left",
    "return": "To go back; to give back",
    "rich": "Having a lot of money",
    "ride": "To travel on something",
    "ring": "A round piece of jewellery; to make a sound",
    "rock": "Hard stone; to move from side to side",
    "roll": "To turn over; a tube of bread",
    "round": "Shaped like a circle",
    "row": "A line of things; to argue",
    "rule": "A statement of what is allowed; to control",
    "run": "To move fast on foot; to manage",
    "safe": "Not in danger",
    "save": "To keep for later; to rescue",
    "scale": "Size or level; a tool for weighing",
    "season": "One of the four parts of the year",
    "seat": "A place to sit",
    "second": "Next after the first; a short unit of time",
    "seem": "To appear to be",
    "sell": "To give something for money",
    "send": "To make something go to a place or person",
    "sense": "A feeling; the ability to understand",
    "serve": "To give food or help; to work for",
    "set": "A group of things; to put in place",
    "shake": "To move quickly from side to side",
    "shape": "The form of something",
    "share": "To give part of something to others; a part",
    "sharp": "Having a fine edge; sudden and strong",
    "shoot": "To fire a gun; to take a photo or film",
    "shop": "Place where things are sold",
    "short": "Small in length or height; not long",
    "show": "To let someone see; a performance",
    "shut": "To close",
    "sign": "A mark or notice; to write your name",
    "sight": "The ability to see; something you see",
    "single": "Only one; not married",
    "sink": "To go under water; a basin",
    "sit": "To rest on a seat",
    "size": "How big or small something is",
    "skin": "Outer layer of the body",
    "slip": "To slide and lose balance; a small mistake",
    "slow": "Not fast",
    "smell": "To notice something with your nose",
    "smile": "To turn up your mouth when happy",
    "snow": "Frozen white water that falls from the sky",
    "soft": "Not hard; gentle",
    "sound": "Something you can hear; healthy",
    "south": "The direction opposite north",
    "space": "An empty area; the area beyond Earth",
    "speak": "To say words",
    "speed": "How fast something moves",
    "spell": "To say or write the letters of a word",
    "spend": "To use money or time",
    "spot": "A small mark; to see",
    "spread": "To cover a larger area",
    "spring": "The season after winter; a metal coil",
    "staff": "People who work somewhere; a long stick",
    "stage": "A raised floor for shows; a step in a process",
    "stand": "To be on your feet; a small shop",
    "star": "A bright object in the night sky; a famous person",
    "start": "To begin",
    "state": "A condition; a part of a country; to say",
    "stay": "To remain in a place",
    "steal": "To take something without permission",
    "step": "A movement of the foot; a stage",
    "stick": "A thin piece of wood; to make something stay",
    "still": "Not moving; up to now",
    "stock": "Goods kept for sale; a share in a company",
    "stop": "To end or no longer move",
    "store": "Place where things are sold; to keep",
    "story": "An account of events; a floor of a building",
    "straight": "Not bent or curved",
    "strange": "Unusual or surprising",
    "street": "Road in a town with buildings",
    "strike": "To hit; to stop work in protest",
    "strong": "Having a lot of power or force",
    "study": "To learn about something",
    "stuff": "Things in general",
    "style": "A way of doing or looking",
    "subject": "A topic; a person under a ruler",
    "succeed": "To do what you wanted",
    "such": "Of this kind; so great",
    "sudden": "Happening quickly and without warning",
    "suffer": "To feel pain or trouble",
    "suggest": "To offer an idea",
    "summer": "The warmest season of the year",
    "supply": "To give or provide",
    "support": "To help or hold up",
    "suppose": "To think or imagine",
    "sure": "Certain",
    "surface": "The outside or top layer",
    "surprise": "Something unexpected",
    "sweet": "Tasting like sugar; kind",
    "swim": "To move through water",
    "table": "Furniture with a flat top; a list of facts",
    "take": "To get or carry something",
    "talk": "To speak",
    "taste": "The flavour of food; to try food",
    "teach": "To help someone learn",
    "team": "A group that works or plays together",
    "tear": "To pull apart; a drop from the eye",
    "tell": "To say something to someone",
    "tend": "To often do something; to care for",
    "term": "A word or phrase; a period of time",
    "test": "A set of questions; to check",
    "thank": "To say you are grateful",
    "thick": "Large between two sides; not thin",
    "thin": "Small between two sides; not fat",
    "thing": "An object or idea",
    "think": "To use your mind",
    "third": "Next after the second",
    "thought": "An idea; the past of think",
    "thousand": "The number 1,000",
    "threat": "A warning of harm",
    "throw": "To send something through the air with your hand",
    "tie": "To fasten with string; a necktie; a draw",
    "time": "The passing of hours, days and years",
    "tiny": "Very small",
    "title": "The name of a book or film; a rank",
    "today": "This day",
    "together": "With each other",
    "tomorrow": "The day after today",
    "tone": "The quality of a sound or colour",
    "tonight": "This night",
    "top": "The highest part",
    "total": "The whole amount",
    "touch": "To put your hand on something",
    "toward": "In the direction of",
    "town": "A place with houses and shops, smaller than a city",
    "track": "A path or road; a song on an album",
    "trade": "Buying and selling; to exchange",
    "train": "A line of railway cars; to teach",
    "travel": "To go from one place to another",
    "treat": "To behave toward someone; to give medical care",
    "tree": "A tall plant with a trunk and branches",
    "trip": "A journey",
    "trouble": "A problem or difficulty",
    "true": "Correct or real",
    "trust": "To believe someone is honest",
    "truth": "What is true",
    "try": "To make an effort; to test",
    "turn": "To move or change direction; a time in order",
    "twice": "Two times",
    "type": "A kind or sort; to write on a keyboard",
    "understand": "To know the meaning of something",
    "unit": "A single thing or measure",
    "upon": "On; on top of",
    "use": "To do something with a thing",
    "usual": "Normal or happening most often",
    "value": "How much something is worth; to care about",
    "various": "Of several different kinds",
    "view": "What you can see; an opinion",
    "visit": "To go to see a person or place",
    "voice": "The sound you make when speaking",
    "wait": "To stay until something happens",
    "walk": "To move on foot",
    "wall": "A side of a room or building",
    "want": "To wish for something",
    "war": "Fighting between countries",
    "warm": "A little hot; friendly",
    "wash": "To clean with water",
    "waste": "To use badly; unwanted material",
    "watch": "To look at for a time; a small clock",
    "water": "Clear liquid that people drink",
    "wave": "A moving line of water; to move your hand",
    "way": "A road or route; a method",
    "weak": "Not strong",
    "wear": "To have clothes on your body",
    "weather": "The state of the air outside",
    "week": "A period of seven days",
    "weight": "How heavy something is",
    "well": "In a good way; healthy; a deep hole for water",
    "west": "The direction opposite east",
    "whether": "If; used to show a choice",
    "white": "The colour of milk or snow",
    "whole": "Complete; all of something",
    "wide": "Large from side to side",
    "wild": "Living or growing in nature; not controlled",
    "win": "To be first in a contest",
    "wind": "Air that moves",
    "window": "An opening in a wall with glass",
    "wine": "An alcoholic drink made from grapes",
    "wing": "Part of a bird used to fly; part of a building",
    "winter": "The coldest season of the year",
    "wise": "Having good judgment",
    "wish": "To want something to happen",
    "woman": "An adult female person",
    "wonder": "To think about with curiosity",
    "wood": "Material from trees",
    "work": "A job; to do a task",
    "world": "The Earth and all people and places",
    "worry": "To feel nervous about a problem",
    "worth": "Having a certain value",
    "write": "To make words on paper or a screen",
    "wrong": "Not correct",
    "year": "A period of 12 months",
    "yellow": "The colour of lemon",
    "yet": "Up to now; still",
    "young": "In an early part of life",
    "wornout": "Very tired; damaged by use",
    "found": "Past of find; to set up or establish",
}


def clean_meaning(text):
    text = re.sub(r"\s+", " ", str(text or "")).strip()
    if not text:
        return ""
    # Drop a leading part-of-speech label, for example "v\t...".
    if "\t" in text:
        text = text.split("\t", 1)[1].strip()
    # Drop leading notes such as "(transitive)" or "(countable)".
    while text.startswith("("):
        end = text.find(")")
        if end < 0:
            break
        rest = text[end + 1:].strip()
        if not rest:
            break
        text = rest
    # Keep the first clause or sentence only.
    for sep in (" — ", " – "):
        if sep in text:
            text = text.split(sep, 1)[0].strip()
    # Do not keep a second sentence.
    m = re.match(r"^(.+?[.!?])\s+[A-Z]", text)
    if m and len(m.group(1)) >= 8:
        text = m.group(1)
    text = text.strip(" .,;:")
    if not text:
        return ""
    text = text[0].upper() + text[1:]
    if len(text) > MAX_MEANING:
        cut = text[:MAX_MEANING - 1]
        if " " in cut:
            cut = cut.rsplit(" ", 1)[0]
        text = cut.rstrip(" .,;:") + "…"
    return text


def cache_meaning(word, cache):
    hit = cache.get(word)
    if not isinstance(hit, dict):
        return ""
    for entry in hit.get("entries") or []:
        for meaning in entry.get("meanings") or []:
            for d in meaning.get("definitions") or []:
                txt = str(d.get("definition") or "").strip()
                if txt:
                    return clean_meaning(txt)
    return ""


def read_old_js():
    if not OLD_JS.exists():
        return {}
    text = OLD_JS.read_text(encoding="utf-8")
    start = text.find("{")
    if start < 0:
        return {}
    try:
        return ast.literal_eval(text[start:].split(";", 1)[0])
    except Exception:
        return {}


def read_existing_json():
    if not OUT.exists():
        return {}
    try:
        data = json.loads(OUT.read_text(encoding="utf-8"))
    except Exception:
        return {}
    out = {}
    for level, words in (data.get("levels") or {}).items():
        if not isinstance(words, dict):
            continue
        for w, m in words.items():
            if m:
                out[w] = str(m)
    return out


def read_csv():
    groups = []
    word_level = {}
    with CSV_PATH.open(encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            level = str(row.get("CEFR") or "").strip().upper()
            if level not in LEVEL_NUM:
                continue
            parts = [p.strip().lower() for p in str(row.get("headword") or "").split("/")]
            parts = [p for p in parts if p]
            if not parts:
                continue
            groups.append(parts)
            n = LEVEL_NUM[level]
            for p in parts:
                if p not in word_level or n < word_level[p]:
                    word_level[p] = n
    return groups, word_level


def strip_parens(text):
    text = re.sub(r"\([^)]*\)", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def pick_datamuse(defs):
    best = None
    for raw in defs or []:
        text = str(raw or "").strip()
        if not text:
            continue
        if "\t" in text:
            text = text.split("\t", 1)[1].strip()
        core = strip_parens(text)
        if not core:
            continue
        low = core.lower()
        penalty = 0.0
        if "obsolete" in low:
            penalty += 100
        if "alternative spelling" in low or "standard spelling" in low:
            penalty += 5
        if core.endswith(":"):
            penalty += 20
        words = core.split()
        if len(words) > 1:
            caps = sum(1 for tok in words[1:] if len(tok) > 1 and tok[0].isupper() and not tok.isupper())
            penalty += caps * 8
        if len(core) > MAX_MEANING:
            penalty += (len(core) - MAX_MEANING) * 0.08
        if len(core) < 14:
            penalty += (14 - len(core)) * 0.05
        if best is None or penalty < best[0]:
            best = (penalty, core)
    return clean_meaning(best[1]) if best else ""


def fetch_datamuse(word):
    url = "https://api.datamuse.com/words?sp=" + urllib.parse.quote(word) + "&md=d&max=1"
    req = urllib.request.Request(url, headers={"User-Agent": "CalibreCrawler/1.0"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=10) as res:
                data = json.loads(res.read().decode("utf-8"))
            defs = (data[0].get("defs") or []) if data else []
            return pick_datamuse(defs)
        except urllib.error.HTTPError as exc:
            if exc.code == 429:
                time.sleep(5 * (attempt + 1))
                continue
            time.sleep(1)
        except Exception:
            time.sleep(1)
    return ""


def fetch_dictionaryapi(word):
    url = "https://api.dictionaryapi.dev/api/v2/entries/en/" + urllib.parse.quote(word)
    req = urllib.request.Request(url, headers={"User-Agent": "CalibreCrawler/1.0"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=10) as res:
                data = json.loads(res.read().decode("utf-8"))
            for entry in data if isinstance(data, list) else []:
                for meaning in entry.get("meanings") or []:
                    for d in meaning.get("definitions") or []:
                        txt = str(d.get("definition") or "").strip()
                        if txt:
                            return clean_meaning(txt)
            return ""
        except urllib.error.HTTPError as exc:
            if exc.code == 429:
                time.sleep(5 * (attempt + 1))
                continue
            if exc.code == 404:
                return ""
            time.sleep(1)
        except Exception:
            time.sleep(1)
    return ""


def base_forms(word):
    out = []
    if word.endswith("ies") and len(word) > 4:
        out.append(word[:-3] + "y")
    if word.endswith("es") and len(word) > 3:
        out.append(word[:-2])
    if word.endswith("s") and len(word) > 3:
        out.append(word[:-1])
    if word.endswith("ied") and len(word) > 4:
        out.append(word[:-3] + "y")
    if word.endswith("ed") and len(word) > 3:
        out.append(word[:-2])
        out.append(word[:-1])
    if word.endswith("ing") and len(word) > 4:
        out.append(word[:-3])
        out.append(word[:-3] + "e")
    if word.endswith("ly") and len(word) > 4:
        out.append(word[:-2])
    if word.endswith("er") and len(word) > 4:
        out.append(word[:-2])
        out.append(word[:-1])
    if word.endswith("est") and len(word) > 5:
        out.append(word[:-3])
    if word.endswith("ness") and len(word) > 5:
        out.append(word[:-4])
    return out


def main():
    groups, word_level = read_csv()
    existing = read_existing_json()
    old = read_old_js()
    try:
        cache = json.loads(DICT_CACHE.read_text(encoding="utf-8"))
        if not isinstance(cache, dict):
            cache = {}
    except Exception:
        cache = {}

    meanings = {}
    for w in word_level:
        m = existing.get(w, "")
        if not m and w in old:
            val = old.get(w) or []
            if isinstance(val, (list, tuple)) and len(val) > 1:
                m = clean_meaning(val[1])
        if not m:
            m = cache_meaning(w, cache)
        if m:
            meanings[w] = m

    for w, m in OVERRIDES.items():
        if w in word_level:
            meanings[w] = clean_meaning(m)

    # Forms in one CSV row share a meaning, for example behavior/behaviour.
    for parts in groups:
        found = next((meanings[p] for p in parts if meanings.get(p)), "")
        if found:
            for p in parts:
                meanings.setdefault(p, found)

    missing = sorted(w for w in word_level if not meanings.get(w))
    print("words: %d, meanings before fetch: %d, missing: %d" % (
        len(word_level), len(meanings), len(missing)), flush=True)

    if missing:
        done = 0
        with ThreadPoolExecutor(max_workers=8) as ex:
            futs = {ex.submit(fetch_datamuse, w): w for w in missing}
            for fut in as_completed(futs):
                w = futs[fut]
                try:
                    m = fut.result()
                except Exception:
                    m = ""
                if m:
                    meanings[w] = m
                done += 1
                if done % 100 == 0:
                    print("  datamuse %d/%d, got %d" % (
                        done, len(missing), sum(1 for x in missing if meanings.get(x))), flush=True)

    left = sorted(w for w in word_level if not meanings.get(w))
    print("missing after datamuse: %d" % len(left), flush=True)
    if left:
        with ThreadPoolExecutor(max_workers=2) as ex:
            futs = {ex.submit(fetch_dictionaryapi, w): w for w in left}
            for fut in as_completed(futs):
                w = futs[fut]
                try:
                    m = fut.result()
                except Exception:
                    m = ""
                if m:
                    meanings[w] = m

    left = sorted(w for w in word_level if not meanings.get(w))
    for w in left:
        if EXTRA_MEANINGS.get(w):
            meanings[w] = EXTRA_MEANINGS[w]

    left = sorted(w for w in word_level if not meanings.get(w))
    for w in left:
        for base in base_forms(w):
            if meanings.get(base):
                meanings[w] = meanings[base]
                break

    left = sorted(w for w in word_level if not meanings.get(w))
    if left:
        print("still without a meaning: %d" % len(left), flush=True)
        print(", ".join(left[:80]), flush=True)

    out = {"source": "myResources/Vocab/ENGLISH_CERF_WORDS.csv", "levels": {}}
    for level in LEVELS:
        words = sorted(w for w, n in word_level.items() if n == LEVEL_NUM[level])
        out["levels"][level] = {w: meanings.get(w, "") for w in words}
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    total = len(word_level)
    filled = sum(1 for w in word_level if meanings.get(w))
    print("wrote %s: %d words, %d with meaning" % (OUT, total, filled), flush=True)
    return 0 if filled == total else 1


if __name__ == "__main__":
    sys.exit(main())
