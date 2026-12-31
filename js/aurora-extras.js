/* AuroraDocs — extra commands: subscript/superscript, horizontal rule, code block,
 * block quote, justify, fullscreen, print, read-only, autosave and special characters.
 * Loaded after the core, before the UI is built. Nothing here uses document.execCommand().
 */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;
  var make = AuroraDocs.make;

  var EXTRA_FEATURES = {
    sub: true, sup: true, hr: true, codeBlock: true, quote: true, justify: true,
    fullscreen: true, print: true, readOnly: true, emoji: true, commandPalette: true, unlink: true
  };

  // [character, English name, German name, search keywords]
  var EMOJI = [
    ['😀', 'Grinning face', 'Grinsendes Gesicht', 'happy smile laugh grin'],
    ['😂', 'Face with tears of joy', 'Gesicht mit Freudentränen', 'laugh tears funny lol joy'],
    ['😍', 'Smiling face with heart-eyes', 'Lächelndes Gesicht mit Herzaugen', 'love heart eyes adore'],
    ['🤔', 'Thinking face', 'Nachdenkendes Gesicht', 'think consider hmm wonder'],
    ['👍', 'Thumbs up', 'Daumen hoch', 'good ok like yes approve'],
    ['👏', 'Clapping hands', 'Klatschende Hände', 'applause clap bravo praise'],
    ['🎉', 'Party popper', 'Partyknaller', 'party celebrate confetti tada'],
    ['🔥', 'Fire', 'Feuer', 'hot flame trend'],
    ['✅', 'Check mark button', 'Häkchen', 'done check tick yes complete'],
    ['❌', 'Cross mark', 'Kreuz', 'no wrong cross delete error'],
    ['⚠️', 'Warning', 'Warnung', 'alert caution danger warning'],
    ['ℹ️', 'Information', 'Information', 'info about help'],
    ['💡', 'Light bulb', 'Glühbirne', 'idea light bulb tip bright'],
    ['📌', 'Pushpin', 'Reißzwecke', 'pin mark keep'],
    ['📎', 'Paperclip', 'Büroklammer', 'attach clip'],
    ['🔗', 'Link', 'Verknüpfung', 'url chain connect'],
    ['📷', 'Camera', 'Kamera', 'photo picture shoot'],
    ['📝', 'Memo', 'Notiz', 'note write edit'],
    ['⭐', 'Star', 'Stern', 'favorite rate shine'],
    ['❤️', 'Red heart', 'Rotes Herz', 'love heart red like'],
    ['😊', 'Smiling face with smiling eyes', 'Lächelndes Gesicht mit lachenden Augen', 'happy smile glad'],
    ['😁', 'Beaming face with smiling eyes', 'Strahlendes Gesicht mit lachenden Augen', 'grin happy smile'],
    ['😉', 'Winking face', 'Zwinkerndes Gesicht', 'wink joke flirt'],
    ['😎', 'Smiling face with sunglasses', 'Lächelndes Gesicht mit Sonnenbrille', 'cool chill'],
    ['🥳', 'Partying face', 'Partygesicht', 'celebrate party'],
    ['😢', 'Crying face', 'Weinendes Gesicht', 'sad tear cry'],
    ['😭', 'Loudly crying face', 'Laut weinendes Gesicht', 'sob cry sad'],
    ['😡', 'Pouting face', 'Verärgertes Gesicht', 'angry mad rage'],
    ['😱', 'Face screaming in fear', 'Angstschreiendes Gesicht', 'shock scream fear'],
    ['😴', 'Sleeping face', 'Schlafendes Gesicht', 'sleep tired'],
    ['🙃', 'Upside-down face', 'Umgedrehtes Gesicht', 'silly ironic'],
    ['🤗', 'Smiling face with open hands', 'Lächelndes Gesicht mit offenen Händen', 'hug welcome'],
    ['🤝', 'Handshake', 'Handschlag', 'deal agreement partner'],
    ['🙏', 'Folded hands', 'Gefaltete Hände', 'please thanks pray'],
    ['👋', 'Waving hand', 'Winkende Hand', 'hello hi bye wave'],
    ['👌', 'OK hand', 'OK-Zeichen', 'ok good perfect yes'],
    ['✌️', 'Victory hand', 'Victory-Zeichen', 'peace win'],
    ['🤞', 'Crossed fingers', 'Gekreuzte Finger', 'luck hope'],
    ['💪', 'Flexed biceps', 'Angespannte Arme', 'strong muscle power'],
    ['🙌', 'Raising hands', 'Erhobene Hände', 'hooray celebrate'],
    ['👀', 'Eyes', 'Augen', 'look see watch'],
    ['🧠', 'Brain', 'Gehirn', 'think smart idea'],
    ['💔', 'Broken heart', 'Gebrochenes Herz', 'sad love breakup'],
    ['💯', 'Hundred points', 'Hundert Punkte', 'perfect score hundred'],
    ['👎', 'Thumbs down', 'Daumen runter', 'bad no dislike'],
    ['🫶', 'Heart hands', 'Herzhände', 'love heart hands'],
    ['🫰', 'Hand with index finger and thumb crossed', 'Hand mit gekreuztem Zeigefinger und Daumen', 'finger heart money'],
    ['🫱', 'Rightwards hand', 'Nach rechts weisende Hand', 'hand right offer'],
    ['🫲', 'Leftwards hand', 'Nach links weisende Hand', 'hand left'],
    ['🫳', 'Palm down hand', 'Handfläche nach unten', 'hand down drop'],
    ['🫴', 'Palm up hand', 'Handfläche nach oben', 'hand up lift offer'],
    ['👊', 'Oncoming fist', 'Faust', 'punch fist'],
    ['✊', 'Raised fist', 'Erhobene Faust', 'fist power'],
    ['🤛', 'Left-facing fist', 'Nach links gerichtete Faust', 'fist'],
    ['🤜', 'Right-facing fist', 'Nach rechts gerichtete Faust', 'fist'],
    ['👐', 'Open hands', 'Offene Hände', 'open hug'],
    ['🤲', 'Palms up together', 'Handflächen nach oben', 'pray offer'],
    ['☝️', 'Index pointing up', 'Nach oben zeigender Finger', 'one point'],
    ['👉', 'Backhand index pointing right', 'Nach rechts zeigender Finger', 'right point'],
    ['👈', 'Backhand index pointing left', 'Nach links zeigender Finger', 'left point'],
    ['👆', 'Backhand index pointing up', 'Nach oben zeigender Finger', 'up point'],
    ['👇', 'Backhand index pointing down', 'Nach unten zeigender Finger', 'down point'],
    ['🖐️', 'Hand with fingers splayed', 'Hand mit gespreizten Fingern', 'stop hand'],
    ['✋', 'Raised hand', 'Erhobene Hand', 'stop high five'],
    ['🖖', 'Vulcan salute', 'Vulkanischer Gruß', 'spock'],
    ['🤚', 'Raised back of hand', 'Erhobene Handrückseite', 'hand'],
    ['🤟', 'Love-you gesture', 'Ich-liebe-dich-Geste', 'love'],
    ['🤘', 'Sign of the horns', 'Teufelsgeste', 'rock'],
    ['🤙', 'Call me hand', 'Anruf-Geste', 'call shaka'],
    ['🧡', 'Orange heart', 'Oranges Herz', 'love'],
    ['💛', 'Yellow heart', 'Gelbes Herz', 'love'],
    ['💚', 'Green heart', 'Grünes Herz', 'love'],
    ['💙', 'Blue heart', 'Blaues Herz', 'love'],
    ['💜', 'Purple heart', 'Lila Herz', 'love'],
    ['🖤', 'Black heart', 'Schwarzes Herz', 'love'],
    ['🤍', 'White heart', 'Weißes Herz', 'love'],
    ['🐶', 'Dog face', 'Hundegesicht', 'dog pet puppy'],
    ['🐱', 'Cat face', 'Katzengesicht', 'cat pet kitty'],
    ['🐭', 'Mouse face', 'Mäusegesicht', 'mouse'],
    ['🦊', 'Fox', 'Fuchs', 'clever'],
    ['🐻', 'Bear', 'Bär', 'bear'],
    ['🐼', 'Panda', 'Panda', 'bear'],
    ['🐨', 'Koala', 'Koala', 'koala'],
    ['🐷', 'Pig face', 'Schweinegesicht', 'pig'],
    ['🐸', 'Frog', 'Frosch', 'frog'],
    ['🐵', 'Monkey face', 'Affengesicht', 'monkey'],
    ['🦁', 'Lion', 'Löwe', 'lion'],
    ['🐝', 'Honeybee', 'Honigbiene', 'bee'],
    ['🦋', 'Butterfly', 'Schmetterling', 'butterfly'],
    ['🐢', 'Turtle', 'Schildkröte', 'slow'],
    ['🐬', 'Dolphin', 'Delfin', 'dolphin'],
    ['🐳', 'Spouting whale', 'Spritzender Wal', 'whale'],
    ['🌸', 'Cherry blossom', 'Kirschblüte', 'flower spring'],
    ['🌻', 'Sunflower', 'Sonnenblume', 'flower sun'],
    ['🌹', 'Rose', 'Rose', 'flower love'],
    ['🌱', 'Seedling', 'Sämling', 'plant grow new'],
    ['🌳', 'Deciduous tree', 'Laubbaum', 'tree nature'],
    ['🍀', 'Four leaf clover', 'Glücksklee', 'luck clover'],
    ['🍎', 'Red apple', 'Roter Apfel', 'apple fruit'],
    ['🍕', 'Pizza', 'Pizza', 'food'],
    ['🎂', 'Birthday cake', 'Geburtstagstorte', 'cake birthday'],
    ['☕', 'Hot beverage', 'Heißes Getränk', 'coffee tea hot'],
    ['🍺', 'Beer mug', 'Bierkrug', 'beer drink'],
    ['🍻', 'Clinking beer mugs', 'Anstoßende Bierkrüge', 'cheers beer'],
    ['🚀', 'Rocket', 'Rakete', 'launch space fast'],
    ['✈️', 'Airplane', 'Flugzeug', 'fly travel plane'],
    ['🚗', 'Automobile', 'Auto', 'car drive'],
    ['🚲', 'Bicycle', 'Fahrrad', 'bike cycle'],
    ['🏠', 'House', 'Haus', 'home building'],
    ['🏢', 'Office building', 'Bürogebäude', 'office work building'],
    ['🗺️', 'World map', 'Weltkarte', 'map world travel'],
    ['🧭', 'Compass', 'Kompass', 'direction navigate'],
    ['🌍', 'Globe showing Europe-Africa', 'Globus Europa-Afrika', 'world earth globe'],
    ['☀️', 'Sun', 'Sonne', 'sunny day bright'],
    ['🌙', 'Crescent moon', 'Mondsichel', 'moon night'],
    ['🌟', 'Glowing star', 'Leuchtender Stern', 'shine sparkle'],
    ['✨', 'Sparkles', 'Funkeln', 'magic shine new'],
    ['⚡', 'High voltage', 'Hochspannung', 'lightning zap power'],
    ['🌈', 'Rainbow', 'Regenbogen', 'colors pride'],
    ['🌊', 'Water wave', 'Welle', 'sea ocean'],
    ['❄️', 'Snowflake', 'Schneeflocke', 'snow cold winter'],
    ['☁️', 'Cloud', 'Wolke', 'cloudy weather'],
    ['🌧️', 'Cloud with rain', 'Regenwolke', 'rain weather'],
    ['🎯', 'Bullseye', 'Zielscheibe', 'target goal aim'],
    ['🏆', 'Trophy', 'Pokal', 'win prize award'],
    ['🏅', 'Sports medal', 'Sportmedaille', 'medal win award'],
    ['⚽', 'Soccer ball', 'Fußball', 'football sport ball'],
    ['🏀', 'Basketball', 'Basketball', 'sport ball'],
    ['🎾', 'Tennis', 'Tennis', 'sport ball'],
    ['🎮', 'Video game', 'Videospiel', 'game play controller'],
    ['🎵', 'Musical note', 'Musiknote', 'music sound'],
    ['🎶', 'Musical notes', 'Musiknoten', 'music song'],
    ['🎨', 'Artist palette', 'Farbpalette', 'art paint design'],
    ['📚', 'Books', 'Bücher', 'read study library'],
    ['📖', 'Open book', 'Aufgeschlagenes Buch', 'read study'],
    ['✏️', 'Pencil', 'Bleistift', 'write edit draw'],
    ['🖊️', 'Pen', 'Stift', 'write ink'],
    ['📅', 'Calendar', 'Kalender', 'date schedule'],
    ['📈', 'Chart increasing', 'Aufsteigendes Diagramm', 'growth up graph'],
    ['📉', 'Chart decreasing', 'Absteigendes Diagramm', 'loss down graph'],
    ['📊', 'Bar chart', 'Balkendiagramm', 'stats graph'],
    ['💰', 'Money bag', 'Geldsack', 'money cash rich'],
    ['💳', 'Credit card', 'Kreditkarte', 'pay card money'],
    ['🛒', 'Shopping cart', 'Einkaufswagen', 'buy shop'],
    ['🔒', 'Locked', 'Verriegelt', 'lock secure private'],
    ['🔓', 'Unlocked', 'Entriegelt', 'open unlock'],
    ['🔑', 'Key', 'Schlüssel', 'password access'],
    ['🔔', 'Bell', 'Glocke', 'notify alert'],
    ['📣', 'Megaphone', 'Megafon', 'announce shout'],
    ['📢', 'Loudspeaker', 'Lautsprecher', 'announce loud'],
    ['✉️', 'Envelope', 'Briefumschlag', 'mail email letter'],
    ['📩', 'Incoming envelope', 'Eingehender Briefumschlag', 'mail receive'],
    ['📞', 'Telephone receiver', 'Telefonhörer', 'call phone'],
    ['📱', 'Mobile phone', 'Mobiltelefon', 'smartphone'],
    ['💻', 'Laptop', 'Laptop', 'computer work'],
    ['🖥️', 'Desktop computer', 'Desktop-Computer', 'monitor'],
    ['🖨️', 'Printer', 'Drucker', 'print'],
    ['💾', 'Floppy disk', 'Diskette', 'save disk'],
    ['📁', 'File folder', 'Ordner', 'folder file'],
    ['📂', 'Open file folder', 'Geöffneter Ordner', 'folder open file'],
    ['📄', 'Page facing up', 'Dokumentseite', 'document page file'],
    ['📋', 'Clipboard', 'Klemmbrett', 'list'],
    ['🗑️', 'Wastebasket', 'Papierkorb', 'delete trash bin'],
    ['⏰', 'Alarm clock', 'Wecker', 'alarm time clock'],
    ['⏱️', 'Stopwatch', 'Stoppuhr', 'timer'],
    ['⏳', 'Hourglass not done', 'Sanduhr', 'wait time'],
    ['🔍', 'Magnifying glass tilted left', 'Lupe nach links', 'search find zoom'],
    ['🔎', 'Magnifying glass tilted right', 'Lupe nach rechts', 'search find zoom'],
    ['🛠️', 'Hammer and wrench', 'Hammer und Schraubenschlüssel', 'tools settings fix'],
    ['⚙️', 'Gear', 'Zahnrad', 'settings options'],
    ['🧩', 'Puzzle piece', 'Puzzleteil', 'puzzle solve'],
    ['💬', 'Speech balloon', 'Sprechblase', 'chat comment'],
    ['💭', 'Thought balloon', 'Gedankenblase', 'think thought idea'],
    ['✔️', 'Check mark', 'Haken', 'check done tick yes'],
    ['❗', 'Exclamation mark', 'Ausrufezeichen', 'alert important'],
    ['❓', 'Question mark', 'Fragezeichen', 'ask question help'],
    ['‼️', 'Double exclamation mark', 'Doppeltes Ausrufezeichen', 'urgent alert'],
    ['➕', 'Plus', 'Plus', 'add'],
    ['➖', 'Minus', 'Minus', 'subtract'],
    ['✖️', 'Multiply', 'Mal', 'times multiply'],
    ['➗', 'Divide', 'Geteilt', 'divide'],
    ['🔄', 'Refresh button', 'Aktualisieren', 'reload repeat refresh'],
    ['🔁', 'Repeat button', 'Wiederholen', 'loop repeat'],
    ['▶️', 'Play button', 'Wiedergabe', 'play start'],
    ['⏸️', 'Pause button', 'Pause', 'stop'],
    ['⏹️', 'Stop button', 'Stopp', 'stop'],
    ['⏭️', 'Next track button', 'Nächster Titel', 'next skip'],
    ['🔴', 'Red circle', 'Roter Kreis', 'red dot'],
    ['🟢', 'Green circle', 'Grüner Kreis', 'green dot'],
    ['🔵', 'Blue circle', 'Blauer Kreis', 'blue dot'],
    ['⚫', 'Black circle', 'Schwarzer Kreis', 'black dot'],
    ['⚪', 'White circle', 'Weißer Kreis', 'white dot'],
    ['🫠', 'Melting face', 'Schmelzendes Gesicht', 'melt hot embarrassed'],
    ['🫡', 'Saluting face', 'Salutierendes Gesicht', 'salute respect yes'],
    ['🫢', 'Face with open eyes and hand over mouth', 'Gesicht mit offenen Augen und Hand über dem Mund', 'surprise shock gasp'],
    ['🫣', 'Face with peeking eye', 'Gesicht mit spähendem Auge', 'peek shy scared'],
    ['🫤', 'Face with diagonal mouth', 'Gesicht mit schrägem Mund', 'unsure confused skeptical'],
    ['🫥', 'Dotted line face', 'Gesicht mit gestrichelter Linie', 'invisible hidden quiet'],
    ['🥹', 'Face holding back tears', 'Gesicht mit zurückgehaltenen Tränen', 'touched grateful proud'],
    ['🫨', 'Shaking face', 'Zitterndes Gesicht', 'shock vibrate earthquake'],
    ['🫷', 'Leftwards pushing hand', 'Nach links drückende Hand', 'push stop left'],
    ['🫸', 'Rightwards pushing hand', 'Nach rechts drückende Hand', 'push stop right'],
    ['🫵', 'Index pointing at viewer', 'Auf den Betrachter zeigender Finger', 'you point accuse'],
    ['🪿', 'Goose', 'Gans', 'bird honk'],
    ['🫎', 'Moose', 'Elch', 'animal antlers'],
    ['🪸', 'Coral', 'Koralle', 'reef sea ocean'],
    ['🪼', 'Jellyfish', 'Qualle', 'sea ocean sting'],
    ['🪷', 'Lotus', 'Lotosblume', 'flower calm yoga'],
    ['🪴', 'Potted plant', 'Topfpflanze', 'plant home green'],
    ['🫐', 'Blueberries', 'Blaubeeren', 'berry fruit'],
    ['🫑', 'Bell pepper', 'Paprika', 'pepper vegetable'],
    ['🫘', 'Beans', 'Bohnen', 'bean food'],
    ['🫚', 'Ginger', 'Ingwer', 'spice root'],
    ['🫛', 'Pea pod', 'Erbsenschote', 'pea vegetable'],
    ['🪩', 'Mirror ball', 'Discokugel', 'disco party dance'],
    ['🪄', 'Magic wand', 'Zauberstab', 'magic spell wizard'],
    ['🫙', 'Jar', 'Einmachglas', 'container storage'],
    ['🪟', 'Window', 'Fenster', 'glass view']
  ];
  // German search words that the German name does not already contain, keyed by character.
  var DE_KEYWORDS = {
    '😀': 'glücklich fröhlich lachen freude', '😂': 'lachen weinen witzig spaß',
    '😍': 'liebe verliebt schwärmen', '🤔': 'überlegen zweifeln grübeln',
    '👍': 'gut einverstanden zustimmen super', '👏': 'applaus beifall klatschen',
    '🎉': 'feiern party konfetti gratulation', '🔥': 'heiß flamme angesagt',
    '✅': 'fertig erledigt richtig', '❌': 'falsch nein fehler löschen',
    '⚠️': 'warnung achtung gefahr', '💡': 'idee tipp einfall',
    '📌': 'merken anheften', '📎': 'anhang befestigen', '📷': 'foto bild',
    '📝': 'schreiben bearbeiten', '⭐': 'favorit bewerten', '❤️': 'liebe',
    '😊': 'glücklich lächeln zufrieden', '😁': 'grinsen freude strahlen',
    '😉': 'zwinkern scherz', '😎': 'cool lässig', '🥳': 'feiern gratulation',
    '😢': 'traurig weinen', '😭': 'traurig schluchzen weinen', '😡': 'wütend sauer ärger',
    '😱': 'schock angst erschrecken', '😴': 'müde schlafen', '🙃': 'ironisch albern',
    '🤗': 'umarmung willkommen umarmen', '🤝': 'vereinbarung handel abmachung',
    '🙏': 'bitte danke beten', '👋': 'hallo tschüss winken', '👌': 'perfekt einverstanden gut',
    '✌️': 'frieden sieg', '🤞': 'glück hoffnung', '💪': 'stark kraft muskel',
    '🙌': 'jubel feiern hurra', '👀': 'schauen sehen beobachten', '🧠': 'denken klug verstand',
    '💔': 'trennung traurig liebeskummer', '💯': 'perfekt hundert', '👎': 'schlecht nein ablehnen',
    '🫶': 'liebe', '👊': 'schlag faust', '✊': 'faust kraft', '☝️': 'eins zeigen hinweis',
    '👉': 'rechts zeigen hinweis', '👈': 'links zeigen hinweis', '👆': 'oben zeigen',
    '👇': 'unten zeigen', '✋': 'halt stopp', '🖖': 'gruß spock',
    '🐶': 'hund haustier', '🐱': 'katze haustier', '🐻': 'bär tier', '🐼': 'panda bär',
    '🐸': 'frosch tier', '🦁': 'löwe tier', '🐝': 'biene insekt', '🦋': 'schmetterling insekt',
    '🐢': 'schildkröte langsam', '🐬': 'delfin meer', '🌸': 'blüte frühling blume',
    '🌻': 'blume sonne', '🌹': 'blume liebe', '🌱': 'pflanze wachsen neu', '🌳': 'baum natur',
    '🍀': 'glück klee', '🍎': 'apfel obst', '🍕': 'essen', '🎂': 'kuchen geburtstag',
    '☕': 'kaffee tee heiß', '🍺': 'bier trinken', '🍻': 'prost bier anstoßen',
    '🚀': 'start rakete weltraum schnell', '✈️': 'flugzeug reise fliegen', '🚗': 'auto fahren',
    '🚲': 'fahrrad rad', '🏠': 'zuhause haus wohnen', '🏢': 'büro arbeit firma',
    '🗺️': 'karte reise welt', '🌍': 'welt erde', '☀️': 'sonne sonnig', '🌙': 'mond nacht',
    '🌟': 'glanz funkeln', '✨': 'zauber glanz neu funkelnd', '⚡': 'blitz strom energie',
    '🌈': 'farben', '🌊': 'meer welle wasser', '❄️': 'schnee kalt winter',
    '☁️': 'wolke wetter', '🌧️': 'regen wetter', '🎯': 'ziel treffer',
    '🏆': 'sieg gewinn', '🏅': 'medaille sieg auszeichnung', '⚽': 'fußball sport',
    '🏀': 'basketball sport', '🎾': 'tennis sport', '🎮': 'spiel spielen konsole',
    '🎵': 'musik ton', '🎶': 'musik lied', '🎨': 'kunst malen farben',
    '📚': 'lesen bücher lernen', '📖': 'lesen buch lernen', '✏️': 'schreiben zeichnen stift',
    '🖊️': 'schreiben stift', '📅': 'datum termin', '📈': 'wachstum steigen diagramm',
    '📉': 'verlust sinken diagramm', '📊': 'statistik diagramm', '💰': 'geld reich kasse',
    '💳': 'bezahlen karte geld', '🛒': 'kaufen einkaufen', '🔒': 'sperren sicher privat',
    '🔓': 'öffnen entsperren', '🔑': 'schlüssel passwort zugang', '🔔': 'benachrichtigung glocke',
    '📣': 'ansage rufen', '📢': 'ansage laut', '✉️': 'brief email post',
    '📞': 'anruf telefon', '📱': 'handy smartphone', '💻': 'computer arbeiten',
    '💾': 'speichern diskette', '📁': 'ordner datei', '📄': 'dokument datei seite',
    '🗑️': 'löschen müll', '⏰': 'wecker uhr zeit', '⏱️': 'stoppuhr zeit', '⏳': 'warten zeit',
    '🔍': 'suchen finden', '🔎': 'suchen finden', '⚙️': 'einstellungen optionen',
    '🧩': 'puzzle lösen', '💬': 'chat kommentar', '💭': 'gedanke idee',
    '✔️': 'erledigt richtig', '❗': 'wichtig achtung', '❓': 'frage fragen',
    '➕': 'hinzufügen plus', '➖': 'abziehen minus', '🔄': 'aktualisieren wiederholen',
    '🔁': 'wiederholen schleife', '▶️': 'start abspielen', '⏸️': 'pause anhalten',
    '⏹️': 'stopp anhalten', '🔴': 'rot punkt', '🟢': 'grün punkt', '🔵': 'blau punkt',
    '⚫': 'schwarz punkt', '⚪': 'weiß punkt',
    '🫠': 'schmelzen heiß peinlich', '🫡': 'respekt ja', '🫢': 'überrascht schock',
    '🫣': 'spähen schüchtern angst', '🫤': 'unsicher verwirrt zweifel',
    '🫥': 'unsichtbar versteckt still', '🥹': 'gerührt dankbar stolz',
    '🫨': 'schock zittern erdbeben', '🫷': 'drücken stopp links',
    '🫸': 'drücken stopp rechts', '🫵': 'du zeigen anklagen',
    '🪿': 'vogel', '🫎': 'tier geweih', '🪸': 'riff meer',
    '🪼': 'meer quallen', '🪷': 'blume ruhe yoga', '🪴': 'pflanze zuhause grün',
    '🫐': 'beere obst', '🫑': 'gemüse', '🫘': 'bohne essen',
    '🫚': 'gewürz wurzel', '🫛': 'erbse gemüse', '🪩': 'disco feiern tanzen',
    '🪄': 'magie zauber', '🫙': 'glas behälter', '🪟': 'glas sicht'
  };
  // Characters that take a skin-tone modifier.
  var TONES = [
    { mod: '', key: 'emojiToneDefault', color: 'linear-gradient(135deg, #f4d7b8 50%, #5c3a21 50%)' },
    { mod: '🏻', key: 'emojiToneLight', color: '#f7d7b5' },
    { mod: '🏼', key: 'emojiToneMediumLight', color: '#e8b98a' },
    { mod: '🏽', key: 'emojiToneMedium', color: '#d29b68' },
    { mod: '🏾', key: 'emojiToneMediumDark', color: '#b07a4a' },
    { mod: '🏿', key: 'emojiToneDark', color: '#5c3a21' }
  ];
  var TONE_CAPABLE = {};
      ('👍 👏 👋 ✌️ 🤞 🙏 🤝 💪 🙌 👌 👎 🫶 🫰 🫱 🫲 🫳 🫴 👊 ✊ 🤛 🤜 👐 🤲 ☝️ 👉 👈 👆 👇 🖐️ ✋ 🖖 🤚 🤟 🤘 🤙 🫷 🫸 🫵')
    .split(' ').forEach(function (ch) { TONE_CAPABLE[ch] = true; });
  function toneChar(ch, tone) {
    if (!tone || !TONE_CAPABLE[ch]) return ch;
    // Emoji modifier sequences do not carry a variation selector after the tone.
    return ch.replace(/\uFE0F$/, '') + tone;
  }
  var SPECIAL = [
    ['—', 'Em dash', 'Gedankenstrich'], ['–', 'En dash', 'Halbgeviertstrich'],
    ['…', 'Ellipsis', 'Auslassungspunkte'], ['©', 'Copyright sign', 'Urheberrechtszeichen'],
    ['®', 'Registered sign', 'Eingetragenes Warenzeichen'], ['™', 'Trademark sign', 'Warenzeichen'],
    ['€', 'Euro sign', 'Euro-Zeichen'], ['£', 'Pound sign', 'Pfundzeichen'],
    ['¥', 'Yen sign', 'Yen-Zeichen'], ['§', 'Section sign', 'Paragraphenzeichen'],
    ['¶', 'Pilcrow sign', 'Absatzzeichen'], ['•', 'Bullet', 'Aufzählungszeichen'],
    ['←', 'Left arrow', 'Pfeil nach links'], ['→', 'Right arrow', 'Pfeil nach rechts'],
    ['↑', 'Up arrow', 'Pfeil nach oben'], ['↓', 'Down arrow', 'Pfeil nach unten'],
    ['≈', 'Almost equal to', 'Ungefähr gleich'], ['≠', 'Not equal to', 'Ungleich'],
    ['≤', 'Less than or equal to', 'Kleiner oder gleich'], ['≥', 'Greater than or equal to', 'Größer oder gleich'],
    ['±', 'Plus-minus sign', 'Plus-minus-Zeichen'], ['×', 'Multiplication sign', 'Malzeichen'],
    ['÷', 'Division sign', 'Divisionszeichen'], ['°', 'Degree sign', 'Gradzeichen'],
    ['½', 'One half', 'Ein Halb'], ['¼', 'One quarter', 'Ein Viertel'],
    ['¾', 'Three quarters', 'Drei Viertel'], ['“', 'Left double quotation mark', 'Anführungszeichen unten'],
    ['”', 'Right double quotation mark', 'Anführungszeichen oben'], ['‘', 'Left single quotation mark', 'Einfaches Anführungszeichen unten'],
    ['’', 'Right single quotation mark', 'Einfaches Anführungszeichen oben']
  ];

  /* ---------- commands (added to the core command registry) ---------- */

  P._registerExtraCommands = function () {
    var self = this;
    var extra = [
      { name: 'sub', group: 'inline', shortcut: 'Mod+,', label: 'sub', run: function (ed) { ed.toggleInline('sub'); },
        active: function (ed) { return ed.isInlineActive('sub'); } },
      { name: 'sup', group: 'inline', shortcut: 'Mod+.', label: 'sup', run: function (ed) { ed.toggleInline('sup'); },
        active: function (ed) { return ed.isInlineActive('sup'); } },
      { name: 'hr', group: 'insert', label: 'hr', run: function (ed) { ed.insertHorizontalRule(); } },
      { name: 'pageBreak', group: 'insert', label: 'pageBreak', icon: 'hr', handlesCode: false,
        run: function (ed) { ed.insertPageBreak(); } },
      { name: 'codeBlock', group: 'insert', label: 'codeBlock', shortcut: 'Mod+Alt+p', run: function (ed) { ed.toggleCodeBlock(); },
        active: function (ed) { return ed.getBlockType() === 'pre'; } },
      { name: 'quote', group: 'text', label: 'quote', shortcut: 'Mod+Shift+q', run: function (ed) { ed.toggleBlockQuote(); },
        active: function (ed) { return ed.getBlockType() === 'blockquote'; } },
      { name: 'justify', group: 'align', type: 'popover', label: 'justify', handlesCode: false,
        popover: function (ed) {
          var self = ed;
          var items = [
            { label: self.t('alignLeft') || 'Left', value: 'left' },
            { label: self.t('alignCenter') || 'Centre', value: 'center' },
            { label: self.t('alignRight') || 'Right', value: 'right' },
            { label: self.t('justifyAlign') || 'Justify', value: 'justify' }
          ];
          return self._listPopover(items, function (value) { self.setAlign(value); });
        } },
      { name: 'fullscreen', group: 'view', type: 'button', label: 'fullscreen', shortcut: 'F11', handlesCode: true,
        run: function (ed) { ed.toggleFullscreen(); },
        active: function (ed) { return !!ed._fullscreen; } },
      { name: 'print', group: 'file', label: 'print', shortcut: 'Mod+p', handlesCode: true, run: function (ed) { ed.print(); } },
      { name: 'commandPalette', group: 'view', label: 'commandPalette', icon: 'search', shortcut: 'Mod+Shift+p', handlesCode: true,
        run: function (ed) { ed.openCommandPalette(); } },
      { name: 'customizeToolbar', group: 'view', label: 'customizeToolbar', icon: 'theme-select', hidden: true, handlesCode: true,
        run: function (ed) { ed.openToolbarCustomize(); } },
      { name: 'customizeRibbon', group: 'view', label: 'customizeRibbon', icon: 'theme-select', hidden: true, handlesCode: true,
        run: function (ed) { ed.openRibbonCustomize(); } },
      { name: 'linkEdit', group: 'link', label: 'link', icon: 'link', hidden: true, contextual: 'link', ribbonOrder: 10,
        enabled: function (ed) { return !!ed._linkAtCaret(); },
        run: function (ed) { ed.openModal('link', { target: ed._linkAtCaret() }); } },
      { name: 'unlink', group: 'link', label: 'unlink', icon: 'unlink', hidden: true, contextual: 'link', ribbonOrder: 20,
        enabled: function (ed) { return !!ed._linkAtCaret(); },
        run: function (ed) {
          var a = ed._linkAtCaret();
          if (a) { ed._pushHistory(); AuroraDocs.unwrap(a); ed.afterEdit(); }
        } },
      { name: 'imageEdit', group: 'image', label: 'editImage', icon: 'image', hidden: true, contextual: 'image', ribbonOrder: 10,
        enabled: function (ed) { return !!ed._imageAtCaret(); },
        run: function (ed) { var img = ed._imageAtCaret(); if (img) ed.openModal('image', { target: img }); } },
      { name: 'imageRemove', group: 'image', label: 'removeMedia', icon: 'image', hidden: true, contextual: 'image', ribbonOrder: 20,
        enabled: function (ed) { return !!ed._imageAtCaret(); },
        run: function (ed) {
          var img = ed._imageAtCaret();
          if (img) ed._removeImage(img);
        } },
      { name: 'readOnly', group: 'view', type: 'button', label: 'readOnly', handlesCode: true,
        run: function (ed) { ed.setReadOnly(!ed.isReadOnly()); },
        active: function (ed) { return ed.isReadOnly(); } },
      { name: 'emoji', group: 'insert', type: 'popover', label: 'emoji', handlesCode: false,
        defaultToolbar: false, panelRole: 'group',
        popover: function (ed) { return ed._charPopover(); } }
    ];
    extra.forEach(function (c) {
      if (self.features[c.name] === false) return;
      self.commands.set(c.name, Object.assign({ type: 'button' }, c));
    });
  };

  /**
   * Print settings, shared by print() and printPreview():
   *
   *   pageSize   'auto' (the browser's default), 'A4', 'Letter', 'Legal', …; when the
   *              paginator creates pages, 'auto' uses A4 because no browser exposes its
   *              default paper size. With no header, footer or page numbers, it stays auto.
   *   margin     any CSS length, or { top, right, bottom, left }
   *   header     running header text, or { left, center, right }; {title}, {date}, {url}
   *              and {author} are replaced
   *   footer     running footer text, or { left, center, right }
   *   pageNumbers  prints page numbers on every page; Chrome ignores the @page margin
   *                boxes, so the print document also lays the content out into pages
   *   pageNumberFormat  page number template with {page}, {pages} and {total}
   *   pageNumberStart   first page number; default 1
   *   firstPage  { header, footer, pageNumbers } overrides for page 1
   *   evenPage   { header, footer, pageNumbers } overrides for even pages
   *   author     PDF author metadata; {author} is also a header/footer token
   *   title      prints the document title in the page header when no header is set
   */
  P._printConfig = function () {
    var cfg = this.options.print === true ? {} : (this.options.print || {});
    var margin = cfg.margin === undefined ? '18mm' : cfg.margin;
    if (margin && typeof margin === 'object') {
      margin = [margin.top || '18mm', margin.right || '18mm', margin.bottom || '18mm', margin.left || '18mm'].join(' ');
    }
    function copySlots(value) {
      if (value === undefined) return '';
      if (value && typeof value === 'object') {
        return { left: value.left == null ? '' : String(value.left),
          center: value.center == null ? '' : String(value.center),
          right: value.right == null ? '' : String(value.right) };
      }
      return value == null ? '' : String(value);
    }
    function copyOverride(value) {
      if (!value || typeof value !== 'object') return null;
      var out = {};
      if (Object.prototype.hasOwnProperty.call(value, 'header')) out.header = copySlots(value.header);
      if (Object.prototype.hasOwnProperty.call(value, 'footer')) out.footer = copySlots(value.footer);
      if (Object.prototype.hasOwnProperty.call(value, 'pageNumbers')) out.pageNumbers = value.pageNumbers !== false;
      return out;
    }
    var start = parseInt(cfg.pageNumberStart, 10);
    if (!isFinite(start) || start < 1) start = 1;
    return {
      pageSize: cfg.pageSize || 'auto',
      margin: margin || '18mm',
      header: copySlots(cfg.header),
      footer: copySlots(cfg.footer),
      pageNumbers: cfg.pageNumbers !== false,
      title: cfg.title !== false,
      pageNumberFormat: cfg.pageNumberFormat === undefined ? 'Page {page} of {pages}' : String(cfg.pageNumberFormat),
      pageNumberStart: start,
      firstPage: copyOverride(cfg.firstPage),
      evenPage: copyOverride(cfg.evenPage),
      author: cfg.author == null ? '' : String(cfg.author)
    };
  };

  /** Fills {title}, {date}, {url}, {author} and {page} in running header/footer text. */
  P._printTokens = function (text, cfg) {
    var title = this.options.title || this.options.id || document.title || 'AuroraDocs';
    var date = '';
    try { date = new Date().toLocaleDateString(this.options.lang || undefined); } catch (e) { date = new Date().toDateString(); }
    var url = '';
    try { url = location.href; } catch (e) { url = ''; }
    var author = (cfg && cfg.author) || '';
    return String(text)
      .replace(/\{title\}/g, title)
      .replace(/\{date\}/g, date)
      .replace(/\{url\}/g, url)
      .replace(/\{author\}/g, author)
      .replace(/\{page\}/g, '');
  };

  /* ---------- block operations ---------- */

  /** Inserts a page break at the caret. It prints (and exports to .docx) as a page break. */
  P.insertPageBreak = function () {
    this._pushHistory();
    var block = this._selectedBlocks()[0];
    var hr = document.createElement('hr');
    hr.className = 'page-break';
    hr.setAttribute('aria-label', this.t('pageBreak') || 'Page break');
    var p = document.createElement('p');
    p.appendChild(document.createElement('br'));
    if (block && block.parentNode) {
      block.parentNode.insertBefore(hr, block.nextSibling);
      hr.parentNode.insertBefore(p, hr.nextSibling);
    } else {
      this.editable.appendChild(hr);
      this.editable.appendChild(p);
    }
    this._placeCaret(p);
    this.afterEdit();
  };

  P.insertHorizontalRule = function () {
    this._pushHistory();
    var r = this._currentRange() || this._restoreRange();
    var hr = document.createElement('hr');
    var block = this._selectedBlocks()[0];
    if (block && block.parentNode) {
      block.parentNode.insertBefore(hr, block.nextSibling);
      var p = document.createElement('p');
      p.appendChild(document.createElement('br'));
      hr.parentNode.insertBefore(p, hr.nextSibling);
      this._placeCaret(p);
    } else {
      this.editable.appendChild(hr);
    }
    this.afterEdit();
  };

  /** Toggles a <pre> block. Lines inside a code block keep their line breaks. */
  P.toggleCodeBlock = function () {
    this._pushHistory();
    var blocks = this._selectedBlocks();
    var isPre = blocks.length && blocks.every(function (b) { return b.nodeName === 'PRE'; });
    var ed = this.editable;
    if (isPre) {
      blocks.forEach(function (b) {
        var p = document.createElement('p');
        p.textContent = b.textContent;
        b.parentNode.replaceChild(p, b);
        selectNode(p);
      });
    } else {
      blocks.forEach(function (b) {
        if (b.nodeName === 'PRE' || b.parentNode === ed && b.nodeName === 'LI') return;
        var pre = document.createElement('pre');
        pre.textContent = b.textContent;
        b.parentNode.replaceChild(pre, b);
        selectNode(pre);
      });
    }
    this.afterEdit();
  };

  /** Toggles a blockquote around the selected blocks. */
  P.toggleBlockQuote = function () {
    this._pushHistory();
    var blocks = this._selectedBlocks();
    // A quote is a blockquote that wraps the selected paragraphs, so look up the enclosing one too.
    var quotes = [];
    blocks.forEach(function (b) {
      var q = b.nodeName === 'BLOCKQUOTE' ? b : enclosing(b, 'BLOCKQUOTE', this.editable);
      if (q && quotes.indexOf(q) < 0) quotes.push(q);
    }, this);
    var isQuote = blocks.length && quotes.length && blocks.every(function (b) {
      return b.nodeName === 'BLOCKQUOTE' || enclosing(b, 'BLOCKQUOTE', this.editable);
    }, this);
    if (isQuote) {
      quotes.forEach(function (q) {
        var parent = q.parentNode;
        while (q.firstChild) parent.insertBefore(q.firstChild, q);
        parent.removeChild(q);
      });
    } else {
      var first = blocks[0];
      if (!first) return;
      var bq = document.createElement('blockquote');
      first.parentNode.insertBefore(bq, first);
      blocks.forEach(function (b) { bq.appendChild(b); });
      selectNode(bq);
    }
    this.afterEdit();
  };

  /* ---------- editor modes ---------- */

  // A transformed, filtered or contained ancestor becomes the containing block for a fixed
  // descendant, so `position: fixed` would cover that ancestor instead of the viewport and its
  // overflow would clip the editor. Fullscreen moves the root out to <body> when that is the case.
  function fixedContainingBlock(el) {
    var doc = el.ownerDocument || document;
    var view = doc.defaultView;
    if (!view) return null;
    for (var node = el.parentElement; node && node !== doc.documentElement; node = node.parentElement) {
      var cs = view.getComputedStyle(node);
      if (!cs) continue;
      if ((cs.transform && cs.transform !== 'none')
        || (cs.translate && cs.translate !== 'none')
        || (cs.rotate && cs.rotate !== 'none')
        || (cs.scale && cs.scale !== 'none')
        || (cs.perspective && cs.perspective !== 'none')
        || (cs.filter && cs.filter !== 'none')
        || (cs.backdropFilter && cs.backdropFilter !== 'none')
        || (cs.containerType && cs.containerType !== 'normal')
        || (cs.contentVisibility && cs.contentVisibility !== 'visible')
        || /(paint|layout|strict|content)/.test(cs.contain || '')
        || /(transform|perspective|filter|contain)/.test(cs.willChange || '')) return node;
    }
    return null;
  }

  // The properties an ancestor selector can change on the root or its chrome. The snapshot is taken
  // while the root is still in place and diffed after the move, so only values the move actually
  // changed are written back; layout the fullscreen class owns (position, inset, width, height) is
  // deliberately absent.
  var FULLSCREEN_STYLE_PROPS = [
    'color', 'background-color', 'background-image', 'background-position', 'background-size', 'background-repeat',
    'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
    'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width',
    'border-top-style', 'border-right-style', 'border-bottom-style', 'border-left-style',
    'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius',
    'box-shadow', 'outline-color', 'outline-width', 'outline-style',
    'font-family', 'font-size', 'font-weight', 'font-style', 'font-variant', 'line-height',
    'letter-spacing', 'word-spacing', 'text-align', 'text-transform', 'text-decoration-line',
    'text-decoration-color', 'text-indent', 'white-space', 'direction', 'writing-mode',
    'opacity', 'visibility', 'fill', 'stroke', 'caret-color', 'accent-color',
    'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
    'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
    'display', 'gap', 'row-gap', 'column-gap', 'flex-direction', 'flex-wrap',
    'align-items', 'align-content', 'justify-content', 'grid-template-columns', 'grid-template-rows',
    'min-width', 'max-width', 'min-height', 'max-height'
  ];

  function styleValues(el) {
    var view = (el.ownerDocument || document).defaultView;
    var cs = view && view.getComputedStyle(el);
    if (!cs) return null;
    var values = {};
    for (var i = 0; i < FULLSCREEN_STYLE_PROPS.length; i++) {
      values[FULLSCREEN_STYLE_PROPS[i]] = cs.getPropertyValue(FULLSCREEN_STYLE_PROPS[i]);
    }
    return values;
  }

  /** A snapshot of the values a reparent can change, for the root and everything inside it. */
  function snapshotFullscreenStyles(root) {
    var nodes = [root].concat(Array.prototype.slice.call(root.querySelectorAll('*')));
    var snap = [];
    for (var i = 0; i < nodes.length; i++) {
      var values = styleValues(nodes[i]);
      if (values) snap.push({ node: nodes[i], values: values });
    }
    // A rule scoped by an ancestor can define a custom property on the root itself (e.g.
    // `#cms .aurora { --brand: … }`); the wrapper carries inherited properties, but a property
    // defined on the root has to come back inline. Descendants inherit it from the root again.
    var view = (root.ownerDocument || document).defaultView;
    var cs = view && view.getComputedStyle(root);
    if (cs && snap[0]) {
      var custom = {};
      for (var j = 0; j < cs.length; j++) {
        var name = cs[j];
        if (name.slice(0, 2) === '--') custom[name] = cs.getPropertyValue(name);
      }
      snap[0].custom = custom;
    }
    return snap;
  }

  /** Re-applies only the values the move changed, remembering what to remove on exit. */
  function applyFullscreenStyles(snap) {
    var changes = [];
    for (var i = 0; i < snap.length; i++) {
      var entry = snap[i], node = entry.node;
      var view = (node.ownerDocument || document).defaultView;
      var cs = view && view.getComputedStyle(node);
      if (!cs) continue;
      var values = entry.values;
      for (var prop in values) {
        if (!Object.prototype.hasOwnProperty.call(values, prop)) continue;
        var wanted = values[prop];
        if (!wanted || cs.getPropertyValue(prop) === wanted) continue;
        changes.push({
          node: node, prop: prop,
          value: node.style.getPropertyValue(prop), priority: node.style.getPropertyPriority(prop)
        });
        node.style.setProperty(prop, wanted, 'important');
      }
      if (entry.custom) {
        for (var name in entry.custom) {
          if (!Object.prototype.hasOwnProperty.call(entry.custom, name)) continue;
          var customValue = entry.custom[name];
          if (!customValue || cs.getPropertyValue(name) === customValue) continue;
          changes.push({
            node: node, prop: name,
            value: node.style.getPropertyValue(name), priority: node.style.getPropertyPriority(name)
          });
          node.style.setProperty(name, customValue);
        }
      }
    }
    return changes;
  }

  function restoreFullscreenStyles(changes) {
    for (var i = changes.length - 1; i >= 0; i--) {
      var change = changes[i];
      if (change.value) change.node.style.setProperty(change.prop, change.value, change.priority);
      else change.node.style.removeProperty(change.prop);
    }
  }

  /** Custom properties are inherited from ancestors; a display:contents host keeps them without a box. */
  function copyAncestorStyleContext(el, host) {
    var doc = el.ownerDocument || document;
    var view = doc.defaultView;
    if (!view) return;
    var chain = [];
    for (var p = el.parentElement; p && p !== doc.documentElement; p = p.parentElement) chain.unshift(p);
    for (var i = 0; i < chain.length; i++) {
      var cs = view.getComputedStyle(chain[i]);
      for (var j = 0; j < cs.length; j++) {
        var name = cs[j];
        if (name.slice(0, 2) === '--') host.style.setProperty(name, cs.getPropertyValue(name));
      }
    }
  }

  /** Moves the root to <body> for the duration of fullscreen, then puts it back. */
  P._breakOutFullscreen = function (on) {
    var doc = this.root.ownerDocument || document;
    if (on) {
      if (this.root.parentNode === doc.body || !fixedContainingBlock(this.root)) return;
      var active = doc.activeElement;
      this._fullscreenHome = { parent: this.root.parentNode, next: this.root.nextSibling };
      this._fullscreenStyle = snapshotFullscreenStyles(this.root);
      var host = doc.createElement('div');
      host.className = 'aurora-fullscreen-host';
      host.style.cssText = 'display:contents';
      copyAncestorStyleContext(this.root, host);
      doc.body.appendChild(host);
      host.appendChild(this.root);
      this._fullscreenHost = host;
      this._fullscreenStyleChanges = applyFullscreenStyles(this._fullscreenStyle);
      // Moving a focused node can drop focus; put it back on whatever the reader was using.
      if (active && this.root.contains(active) && typeof active.focus === 'function') {
        try { active.focus({ preventScroll: true }); } catch (e) { active.focus(); }
      }
      return;
    }
    var home = this._fullscreenHome;
    this._fullscreenHome = null;
    if (home) {
      if (home.parent && home.parent.isConnected) {
        home.parent.insertBefore(this.root, home.next && home.next.parentNode === home.parent ? home.next : null);
      } else {
        doc.body.appendChild(this.root);
      }
    }
    if (this._fullscreenHost && this._fullscreenHost.parentNode) this._fullscreenHost.parentNode.removeChild(this._fullscreenHost);
    this._fullscreenHost = null;
    // Back among its ancestors first, so removing the inline copies cannot flash the unstyled state.
    if (this._fullscreenStyleChanges) restoreFullscreenStyles(this._fullscreenStyleChanges);
    this._fullscreenStyle = null;
    this._fullscreenStyleChanges = null;
  };

  // The class rule is the fallback; the same layout is also written inline with !important, because
  // a host page rule such as `#app .aurora { position: relative !important }` outranks every
  // stylesheet selector. An inline important value wins over that, and it is removed on exit.
  function fullscreenLayout() {
    var view = (typeof window !== 'undefined' && window) || {};
    var dvh = view.CSS && view.CSS.supports && view.CSS.supports('height', '100dvh');
    return [
      ['position', 'fixed'], ['inset', '0'], ['z-index', '10000'],
      ['width', '100%'], ['height', dvh ? '100dvh' : '100%'], ['max-width', 'none'],
      ['border-radius', '0'], ['margin', '0'], ['display', 'flex'],
      ['flex-direction', 'column'], ['overscroll-behavior', 'contain']
    ];
  }

  P._applyFullscreenLayout = function () {
    if (this._fullscreenLayout) return;
    var layout = fullscreenLayout(), saved = [];
    for (var i = 0; i < layout.length; i++) {
      var prop = layout[i][0];
      saved.push({
        prop: prop,
        value: this.root.style.getPropertyValue(prop),
        priority: this.root.style.getPropertyPriority(prop)
      });
      this.root.style.setProperty(prop, layout[i][1], 'important');
    }
    this._fullscreenLayout = saved;
  };

  P._clearFullscreenLayout = function () {
    var saved = this._fullscreenLayout;
    if (!saved) return;
    this._fullscreenLayout = null;
    for (var i = saved.length - 1; i >= 0; i--) {
      var item = saved[i];
      if (item.value) this.root.style.setProperty(item.prop, item.value, item.priority);
      else this.root.style.removeProperty(item.prop);
    }
  };

  /**
   * The page behind a fullscreen editor must not scroll: its scrollbar takes width from the mode,
   * and the page moves under a box that already covers it. The two overflow values come back with
   * their priority on exit, so a host's own setup is kept.
   */
  P._lockPageScroll = function (on) {
    if (typeof document === 'undefined' || !document.body) return;
    if (on) {
      if (this._pageScrollSaved) return;
      this._pageScrollSaved = [document.documentElement, document.body].map(function (node) {
        return {
          node: node,
          value: node.style.getPropertyValue('overflow'),
          priority: node.style.getPropertyPriority('overflow')
        };
      });
      this._pageScrollSaved.forEach(function (item) {
        item.node.style.setProperty('overflow', 'hidden', 'important');
      });
      return;
    }
    var saved = this._pageScrollSaved;
    if (!saved) return;
    this._pageScrollSaved = null;
    saved.forEach(function (item) {
      if (item.value) item.node.style.setProperty('overflow', item.value, item.priority);
      else item.node.style.removeProperty('overflow');
    });
  };

  P.toggleFullscreen = function () {
    var on = !this._fullscreen;
    this._fullscreen = on;
    // Take the inline layout off first, so the move home and the style restore see the page's own
    // inline values and not the ones this mode wrote.
    if (!on) {
      this._clearFullscreenLayout();
      this._lockPageScroll(false);
      this._breakOutFullscreen(false);
    }
    this.root.classList.toggle('aurora-fullscreen', on);
    if (on) {
      this._breakOutFullscreen(true);
      this._applyFullscreenLayout();
      this._lockPageScroll(true);
    }
    this._setFullscreenToolbar(on);
    this._fullscreenPrintHook(on);
    this.emit('fullscreen', { on: on });
    this._updateState && this._updateState();
  };

  /** True when the visible area is a phone's: a narrow window, or a short one in landscape. */
  P._fsNarrow = function () {
    if (typeof window === 'undefined') return false;
    var vv = window.visualViewport;
    var w = vv && vv.width ? vv.width : window.innerWidth;
    var h = vv && vv.height ? vv.height : window.innerHeight;
    return w <= 560 || h <= 420;
  };

  /** Opens the folded bar. The keyboard path moves the focus to the first command. */
  P._fsShowBar = function (focusFirst) {
    var tb = this.toolbar;
    if (!tb) return;
    var ed = this.editable;
    var top = ed ? ed.scrollTop : 0;
    tb.classList.add('aurora-tb-show');
    var grip = tb.querySelector('.aurora-fs-grip');
    if (grip) grip.setAttribute('aria-expanded', 'true');
    // The bar hides its overflow commands only while this mode is on, so it is laid out again now
    // that its own rule applies; that is what turns the open bar into one row with More.
    if (typeof this._layoutFlatToolbar === 'function') this._layoutFlatToolbar();
    if (focusFirst) {
      var first = tb.querySelector('.aurora-btn:not([disabled])');
      if (first) first.focus({ preventScroll: true });
    }
    // The bar grows above the text, which moves the page under the caret: put it back.
    var restore = function () { if (ed) ed.scrollTop = top; };
    restore();
    (window.requestAnimationFrame || function (fn) { setTimeout(fn, 0); })(restore);
  };

  /**
   * Folds the bar back to the grip, where a focus cannot open it by itself. Folding shortens the bar
   * above the text, so the scroll position and the selection come back exactly where they were.
   */
  P._fsFoldBar = function (focusGrip) {
    var tb = this.toolbar;
    if (!tb) return;
    var ed = this.editable;
    var top = ed ? ed.scrollTop : 0, left = ed ? ed.scrollLeft : 0;
    var range = !focusGrip && this._currentRange ? this._currentRange() : null;
    if (range) range = range.cloneRange();
    tb.classList.remove('aurora-tb-show');
    var grip = tb.querySelector('.aurora-fs-grip');
    if (grip) {
      grip.setAttribute('aria-expanded', 'false');
      if (focusGrip) grip.focus({ preventScroll: true });
    }
    var restore = function () {
      if (!ed) return;
      ed.scrollTop = top;
      ed.scrollLeft = left;
      if (range) {
        var sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
      }
    };
    restore();
    (window.requestAnimationFrame || function (fn) { setTimeout(fn, 0); })(restore);
  };

  /** A command chosen from the folded bar folds it again, so the text keeps the room. */
  P._fsAfterCommand = function (cmd) {
    var tb = this.toolbar;
    if (!tb || !this._fsToolbarFolded) return;
    if (!cmd || cmd.name === 'fullscreen') return;
    // A panel is anchored to its button, so its command keeps the bar open until the panel closes.
    if (cmd.type === 'popover' || typeof cmd.popover === 'function') return;
    if (!tb.classList.contains('aurora-tb-show')) return;
    this._fsFoldBar(false);
  };

  /** Alt+F10 puts the keyboard on the toolbar, as a desktop program does. */
  P._fsToolbarKey = function (e) {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.key !== 'F10') return;
    var tb = this.toolbar;
    if (!tb) return;
    e.preventDefault();
    if (this._fsToolbarFolded) { this._fsShowBar(true); return; }
    var first = tb.querySelector('.aurora-btn:not([disabled]), .aurora-fs-grip');
    if (first) first.focus({ preventScroll: true });
  };

  /**
   * The grip is a button, so a reader without a pointer has a focus stop and a way to open the
   * bar. It is rebuilt with the toolbar, because a render clears the bar.
   */
  P._appendFoldGrip = function () {
    var self = this, tb = this.toolbar;
    if (!tb || !this._fsToolbarFolded) return;
    var grip = tb.querySelector('.aurora-fs-grip');
    if (!grip) {
      grip = document.createElement('button');
      grip.type = 'button';
      grip.className = 'aurora-fs-grip';
      grip.setAttribute('aria-label', this.t('showToolbar'));
      grip.setAttribute('aria-expanded', 'false');
      grip.addEventListener('click', function () { self._fsShowBar(true); });
      tb.insertBefore(grip, tb.firstChild);
    }
    // A phone folds the bar, so the command that leaves the mode must stay in reach even when the
    // bar is shut. It sits in the corner beside the grip and works in both states.
    var exit = tb.querySelector('.aurora-fs-exit');
    if (!exit) {
      exit = document.createElement('button');
      exit.type = 'button';
      exit.className = 'aurora-fs-exit';
      exit.setAttribute('aria-label', this.t('exitFullscreen'));
      exit.textContent = '\u00d7';
      exit.addEventListener('mousedown', function (e) { e.preventDefault(); });
      exit.addEventListener('click', function () {
        if (self._fullscreen) self.toggleFullscreen();
        if (self.editable) self.editable.focus({ preventScroll: true });
      });
      tb.appendChild(exit);
    }
    if (!this._fsGripKey) {
      this._fsGripKey = function (e) {
        if (e.key !== 'Escape' || !tb.classList.contains('aurora-tb-show')) return;
        e.preventDefault();
        e.stopPropagation();
        self._fsFoldBar(true);
      };
      tb.addEventListener('keydown', this._fsGripKey);
    }
    grip.setAttribute('aria-expanded', String(tb.classList.contains('aurora-tb-show')));
  };

  // A phone has no room for a row of buttons above the text, so fullscreen there folds the toolbar
  // to a short grip. A touch opens it, a second touch on the text folds it, Enter on the grip opens
  // it for the keyboard, and a window that is widened again brings the whole bar back, because the
  // fold is checked on every resize. The check reads the visible area, so a keyboard that covers
  // half the screen, or a phone held sideways, folds the bar too.
  P._setFullscreenToolbar = function (on, resized) {
    var self = this, tb = this.toolbar;
    if (!tb) return;
    var fold = !!(on && this._fsNarrow() && !this.options.autoHideToolbar);
    this.root.classList.toggle('aurora-fs-compact', fold);
    if (on && !this._fsResize) {
      this._fsResize = function () { self._setFullscreenToolbar(true, true); };
      window.addEventListener('resize', this._fsResize);
      if (window.visualViewport) window.visualViewport.addEventListener('resize', this._fsResize);
    }
    if (on && !this._fsKey) {
      this._fsKey = function (e) { self._fsToolbarKey(e); };
      document.addEventListener('keydown', this._fsKey, true);
    }
    if (!on && this._fsResize) {
      window.removeEventListener('resize', this._fsResize);
      if (window.visualViewport) window.visualViewport.removeEventListener('resize', this._fsResize);
      this._fsResize = null;
    }
    if (!on && this._fsKey) {
      document.removeEventListener('keydown', this._fsKey, true);
      this._fsKey = null;
    }
    if (fold === !!this._fsToolbarFolded) return;
    this._fsToolbarFolded = fold;
    if (fold) {
      this._setupAutoHide();
      // The bar stays folded until a pointer on the text or the grip opens it. One pointer event
      // covers mouse, touch and pen, so a tap cannot toggle the bar twice.
      if (!this._fsWake) {
        this._fsWake = function (e) {
          if (e.target.closest && e.target.closest('.aurora-fs-grip')) return;
          if (tb.contains(e.target)) return;
          if (tb.classList.contains('aurora-tb-show')) self._fsFoldBar(false);
          else self._fsShowBar(false);
        };
        this.main.addEventListener('pointerdown', this._fsWake, true);
      }
      if (!resized) tb.classList.remove('aurora-tb-show');
      this._appendFoldGrip();
    } else {
      this._teardownAutoHide();
      if (this._fsWake) {
        this.main.removeEventListener('pointerdown', this._fsWake, true);
        this._fsWake = null;
      }
      var grip = tb.querySelector('.aurora-fs-grip');
      if (grip && grip.parentNode) grip.parentNode.removeChild(grip);
      var exit = tb.querySelector('.aurora-fs-exit');
      if (exit && exit.parentNode) exit.parentNode.removeChild(exit);
      if (this._fsGripKey) {
        tb.removeEventListener('keydown', this._fsGripKey);
        this._fsGripKey = null;
      }
    }
  };

  /**
   * A browser print of the page while the editor fills the window would print one viewport-tall box
   * instead of the document. The editor leaves fullscreen for the print and comes back after it.
   * The listeners last for one fullscreen pass, so nothing is left on the page when the mode ends.
   */
  P._fullscreenPrintHook = function (on) {
    var self = this;
    var want = !!(on || this._fsPrintResume);
    if (want && !this._onBeforePrint) {
      this._onBeforePrint = function () {
        if (!self._fullscreen) return;
        self._fsPrintResume = true;
        self.toggleFullscreen();
      };
      this._onAfterPrint = function () {
        if (!self._fsPrintResume) return;
        self._fsPrintResume = false;
        self.toggleFullscreen();
      };
      window.addEventListener('beforeprint', this._onBeforePrint);
      window.addEventListener('afterprint', this._onAfterPrint);
      return;
    }
    if (!want && this._onBeforePrint) {
      window.removeEventListener('beforeprint', this._onBeforePrint);
      window.removeEventListener('afterprint', this._onAfterPrint);
      this._onBeforePrint = null;
      this._onAfterPrint = null;
    }
  };

  /**
   * The lock is a view-only state for publishing: no editing, no toolbar, and a context menu with
   * only print and fullscreen. Unlike Read-only it cannot be undone from the page; the caller
   * unlocks it with setLocked(false). Print and fullscreen stay available while locked.
   */
  P.isLocked = function () { return !!this._locked; };

  P.setLocked = function (on) {
    this._locked = !!on;
    var locked = this._locked;
    this.root.classList.toggle('aurora-locked', locked);
    this.editable.setAttribute('contenteditable', locked ? 'false' : 'true');
    // The toolbar is hidden and stays hidden: auto-hide and the pin cannot show it while locked.
    // The pin is removed too, so a locked editor has no control for opening the toolbar.
    if (this.toolbar) {
      this.toolbar.hidden = locked;
      this.toolbar.setAttribute('aria-hidden', locked ? 'true' : 'false');
      if (locked) this.toolbar.classList.remove('aurora-tb-show', 'aurora-tb-pinned');
      var pin = this.toolbar.querySelector('.aurora-tb-pin');
      if (locked && pin) pin.parentNode.removeChild(pin);
      if (!locked && this.options.autoHideToolbar && !this.toolbar.querySelector('.aurora-tb-pin')) {
        if (typeof this._appendAutoHidePin === 'function') this._appendAutoHidePin();
      }
    }
    this.emit('locked', { on: locked });
    if (typeof this._updateState === 'function') this._updateState();
  };

  P.isReadOnly = function () { return !!this._readOnly; };

  P.setReadOnly = function (on) {
    // A locked editor stays locked: read-only cannot release it, and releasing read-only does not unlock it.
    if (this._locked) return;
    this._readOnly = !!on;
    this.editable.setAttribute('contenteditable', on ? 'false' : 'true');
    this.root.classList.toggle('aurora-readonly', !!on);
    if (this._updateToolbarMode) this._updateToolbarMode();
    this.emit('readonly', { on: !!on });
    this._updateState && this._updateState();
  };

  /**
   * Lays the print document into page boxes with the header, footer and "Page N of M" on each
   * page. The editor calls it with the preview or print window, so the print document has no inline
   * script and works under the documented Content Security Policy. It builds fresh nodes from a
   * saved copy of the content on each pass, so it runs at once, again on load and before print.
   */
  function printPaginate(win, cfg) {
    if (!cfg || !win || !win.document) return;
    var document = win.document;
    var window = win;
    // The CSS named page sizes.
    var SIZES = {
      a3: ['297mm', '420mm'], a4: ['210mm', '297mm'], a5: ['148mm', '210mm'],
      b4: ['250mm', '353mm'], b5: ['176mm', '250mm'], 'jis-b4': ['257mm', '364mm'],
      'jis-b5': ['182mm', '257mm'], letter: ['215.9mm', '279.4mm'],
      legal: ['215.9mm', '355.6mm'], ledger: ['11in', '17in']
    };
    var rawSize = String(cfg.pageSize || 'auto').trim().toLowerCase();
    var landscape = /\blandscape\b/.test(rawSize);
    var sizeKey = rawSize.replace(/\b(portrait|landscape)\b/g, '').trim();
    var pair = SIZES[sizeKey];
    if (!pair) {
      var parts = sizeKey.split(/\s+/);
      if (parts.length === 2 && /^\d*\.?\d+(mm|cm|in|pt|px)$/.test(parts[0])
        && /^\d*\.?\d+(mm|cm|in|pt|px)$/.test(parts[1])) pair = parts;
    }
    // Browsers do not expose their default paper size, so 'auto' and any unknown name use A4.
    if (!pair) pair = SIZES.a4;
    if (landscape) pair = [pair[1], pair[0]];
    var pageNumbersOn = cfg.pageNumbers !== false;
    var pageFormat = cfg.pageNumberFormat;
    var pageStart = cfg.pageNumberStart;
    var firstCfg = cfg.firstPage && typeof cfg.firstPage === 'object' ? cfg.firstPage : null;
    var evenCfg = cfg.evenPage && typeof cfg.evenPage === 'object' ? cfg.evenPage : null;
    var graphemeSegmenter = null;
    try {
      var Segmenter = win.Intl && win.Intl.Segmenter;
      if (Segmenter) graphemeSegmenter = new Segmenter(undefined, { granularity: 'grapheme' });
    } catch (e) { graphemeSegmenter = null; }

    var content = document.getElementById('print-content');
    if (!content) return;
    // Keep the nodes and clone them on each pass. Reparsing an HTML string would need a
    // TrustedHTML policy in the fresh print window, where the editor's policy does not exist.
    var sourceNodes = Array.prototype.slice.call(content.childNodes);
    var sourceLength = content.textContent.length;
    var oldRunning = document.querySelectorAll('body > .running');
    var i;
    for (i = 0; i < oldRunning.length; i++) oldRunning[i].parentNode.removeChild(oldRunning[i]);
    content.parentNode.removeChild(content);
    var rule = document.createElement('style');
    rule.id = 'print-page-rule';
    rule.textContent = '@page{size:' + pair[0] + ' ' + pair[1] + ';margin:0}';
    document.head.appendChild(rule);

    var probe = document.createElement('div');
    probe.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;box-sizing:border-box;width:'
      + pair[0] + ';height:' + pair[1] + ';padding:' + cfg.margin;
    document.body.appendChild(probe);
    var box = probe.getBoundingClientRect();
    var probeStyle = window.getComputedStyle(probe);
    var pageW = box.width;
    var innerH = box.height - (parseFloat(probeStyle.paddingTop) || 0)
      - (parseFloat(probeStyle.paddingBottom) || 0);
    probe.parentNode.removeChild(probe);

    var wrap = null;
    var pages = [];
    var current = null;
    var bodyH = 0;

    // The screen preview scales every page to the window width; print keeps the real paper size.
    function fitPage() {
      if (!pageW) return;
      var avail = Math.max(1, (win.innerWidth || pageW) - 24);
      var scale = Math.min(1, avail / pageW);
      var root = document.documentElement;
      if (root && root.style) root.style.setProperty('--print-fit', String(Math.round(scale * 1000) / 1000));
    }

    function fillSlots(el, spec) {
      el.textContent = '';
      el.className = el.className.replace(/\s*has-slots\b/g, '');
      if (spec === undefined || spec === null) return;
      if (typeof spec !== 'object') { el.textContent = String(spec); return; }
      var cols = ['left', 'center', 'right'], any = false;
      for (var s = 0; s < 3; s++) {
        if (spec[cols[s]] != null && String(spec[cols[s]])) any = true;
      }
      if (!any) return;
      el.className += ' has-slots';
      for (var t = 0; t < 3; t++) {
        var span = document.createElement('span');
        span.className = 'print-slot print-slot-' + cols[t];
        span.textContent = spec[cols[t]] == null ? '' : String(spec[cols[t]]);
        el.appendChild(span);
      }
    }
    function pageOverride(index) {
      if (index === 0 && firstCfg) return firstCfg;
      if (evenCfg && index % 2 === 1) return evenCfg;
      return null;
    }
    function pageSlot(index, which) {
      var ov = pageOverride(index);
      if (ov && Object.prototype.hasOwnProperty.call(ov, which) && ov[which] !== undefined) return ov[which];
      return cfg[which] || '';
    }
    function showsPageNumber(index) {
      var ov = pageOverride(index);
      if (ov && Object.prototype.hasOwnProperty.call(ov, 'pageNumbers') && ov.pageNumbers !== undefined) return ov.pageNumbers !== false;
      return pageNumbersOn;
    }
    function pageLabel(index, total) {
      var n = pageStart + index;
      var last = pageStart + total - 1;
      return pageFormat.replace(/\{page\}/g, String(n)).replace(/\{pages\}|\{total\}/g, String(last));
    }
    function buildPage() {
      var index = pages.length;
      var page = document.createElement('div');
      page.className = 'print-page';
      page.setAttribute('role', 'group');
      page.style.width = pair[0];
      page.style.height = pair[1];
      page.style.padding = cfg.margin;
      var top = document.createElement('div');
      top.className = 'running running-top';
      top.setAttribute('aria-hidden', 'true');
      fillSlots(top, pageSlot(index, 'header'));
      var body = document.createElement('div');
      body.className = 'print-page-body';
      body.style.height = bodyH + 'px';
      var foot = document.createElement('div');
      foot.className = 'print-page-footer';
      var bottom = document.createElement('div');
      bottom.className = 'running running-bottom';
      bottom.setAttribute('aria-hidden', 'true');
      fillSlots(bottom, pageSlot(index, 'footer'));
      var number = document.createElement('div');
      number.className = 'print-page-number';
      number.textContent = '';
      foot.appendChild(bottom);
      foot.appendChild(number);
      page.appendChild(top);
      page.appendChild(body);
      page.appendChild(foot);
      return { el: page, body: body, top: top, foot: foot, bottom: bottom, number: number };
    }
    function fits() { return current.body.scrollHeight <= bodyH + 1; }
    function hasContent() { return current.body.childNodes.length > 0; }
    function newPage() {
      current = buildPage();
      wrap.appendChild(current.el);
      pages.push(current);
    }
    function isBreak(node) {
      return !!(node && node.nodeType === 1 && node.classList && node.classList.contains('page-break'));
    }
    var BLOCKS = /^(P|DIV|H[1-6]|UL|OL|LI|TABLE|THEAD|TBODY|TFOOT|TR|BLOCKQUOTE|FIGURE|SECTION|ARTICLE|PRE|DL|DT|DD)$/;
    function hasBlockChildren(el) {
      for (var k = 0; k < el.children.length; k++) {
        if (BLOCKS.test(el.children[k].tagName)) return true;
      }
      return false;
    }
    function bodyAppend(node) { current.body.appendChild(node); }
    function pieceFits(piece, append) {
      append = append || bodyAppend;
      append(piece);
      var ok = fits();
      if (piece.parentNode) piece.parentNode.removeChild(piece);
      return ok;
    }
    function hasClass(el, cls) {
      return !!(el && el.classList && el.classList.contains(cls));
    }
    var BREAK_STYLE = {
      before: /(?:^|;)\s*(?:break|page-break)-before\s*:\s*(?:page|always)/i,
      after: /(?:^|;)\s*(?:break|page-break)-after\s*:\s*(?:page|always)/i
    };
    function explicitBreak(el, side) {
      if (!el || el.nodeType !== 1) return false;
      if (hasClass(el, 'page-break-' + side) || hasClass(el, side === 'before' ? 'break-before' : 'break-after')) return true;
      var dp = el.getAttribute('data-page-break');
      if (dp === side || dp === 'both') return true;
      var style = el.getAttribute('style') || '';
      return BREAK_STYLE[side].test(style);
    }
    function keepWithNext(el) {
      if (!el || el.nodeType !== 1) return false;
      if (/^H[1-6]$/.test(el.tagName) || hasClass(el, 'keep-with-next')) return true;
      var style = el.getAttribute('style') || '';
      return /(?:break-after|page-break-after)\s*:\s*avoid/i.test(style);
    }
    function nextContent(nodes, start) {
      for (var n = start + 1; n < nodes.length; n++) {
        var node = nodes[n];
        if (node.nodeType === 3 && !/\S/.test(node.nodeValue)) continue;
        if (isBreak(node)) return null;
        return node;
      }
      return null;
    }
    function shrinkMedia(root, maxH) {
      if (!root || root.nodeType !== 1) return;
      var media = [];
      if (/^(IMG|SVG|VIDEO|CANVAS)$/.test(root.tagName)) media.push(root);
      if (root.querySelectorAll) {
        var found = root.querySelectorAll('img,svg,video,canvas');
        for (var m = 0; m < found.length; m++) media.push(found[m]);
      }
      if (!media.length) return;
      var rootH = root.getBoundingClientRect ? root.getBoundingClientRect().height : 0;
      for (var i = 0; i < media.length; i++) {
        var item = media[i];
        var avail;
        if (maxH) avail = maxH;
        else {
          var itemH = item.getBoundingClientRect ? item.getBoundingClientRect().height : 0;
          var otherH = Math.max(0, rootH - itemH);
          avail = Math.max(24, bodyH - otherH - 4);
        }
        item.style.maxHeight = avail + 'px';
        item.style.height = 'auto';
        item.style.maxWidth = '100%';
        item.style.width = 'auto';
      }
      if (!maxH) {
        var guard = 0;
        while (guard++ < 10 && !fits()) {
          var over = current.body.scrollHeight - current.body.clientHeight;
          if (over <= 0) break;
          var reduced = false;
          for (var n = 0; n < media.length; n++) {
            var cur = parseFloat(media[n].style.maxHeight);
            var nextH = Math.max(24, (isNaN(cur) ? bodyH : cur) - over - 8);
            if (isNaN(cur) || nextH < cur) {
              media[n].style.maxHeight = nextH + 'px';
              reduced = true;
            }
          }
          if (!reduced) break;
        }
      }
    }
    function hideMarker(node) {
      if (!node || node.tagName !== 'LI') return node;
      var style = node.getAttribute('style') || '';
      if (!/list-style/i.test(style)) node.setAttribute('style', (style ? style.replace(/;\s*$/, '') + ';' : '') + 'list-style:none');
      return node;
    }
    function graphemeEnds(text, start, end, out) {
      var sub = text.slice(start, end);
      if (graphemeSegmenter && typeof Symbol !== 'undefined' && Symbol.iterator) {
        try {
          var it = graphemeSegmenter.segment(sub)[Symbol.iterator]();
          var step;
          while (!(step = it.next()).done) {
            var idx = step.value.index + step.value.segment.length;
            if (idx > 0 && idx < sub.length) out.push(start + idx);
          }
          return;
        } catch (e) { /* fall back below */ }
      }
      var pos = 0;
      while (pos < sub.length) {
        if (pos > 0) out.push(start + pos);
        var code = sub.charCodeAt(pos);
        pos += (code >= 0xD800 && code <= 0xDBFF && pos + 1 < sub.length) ? 2 : 1;
      }
    }
    function textBoundaries(text) {
      var ends = [];
      if (!text) return ends;
      var re = /\S+/g, match;
      var hasSpace = /\s/.test(text);
      while ((match = re.exec(text))) {
        var start = match.index, end = match.index + match[0].length;
        ends.push(end);
        var word = match[0];
        var cjk = /[\u2e80-\u9fff\uf900-\ufaff\uac00-\ud7af\u3040-\u30ff]/.test(word);
        if (!hasSpace || word.length > 16 || cjk) graphemeEnds(text, start, end, ends);
      }
      if (!ends.length && /\S/.test(text)) ends.push(text.length);
      ends.sort(function (a, b) { return a - b; });
      var unique = [];
      for (var i = 0; i < ends.length; i++) {
        if (ends[i] > 0 && ends[i] <= text.length && (!unique.length || ends[i] !== unique[unique.length - 1])) unique.push(ends[i]);
      }
      if (!unique.length && text.length) unique.push(text.length);
      return unique;
    }
    function preBoundaries(text) {
      var ends = [];
      for (var i = 0; i < text.length; i++) {
        if (text.charAt(i) === '\n') ends.push(i + 1);
      }
      return ends.length ? ends : textBoundaries(text);
    }
    function locate(el, offset) {
      var walker = document.createTreeWalker(el, (window.NodeFilter && window.NodeFilter.SHOW_TEXT) || 4, null, false);
      var pos = 0, node, last = null;
      while ((node = walker.nextNode())) {
        var len = node.nodeValue.length;
        if (offset <= pos + len) return [node, offset - pos];
        pos += len;
        last = node;
      }
      return last ? [last, last.nodeValue.length] : [el, el.childNodes.length];
    }
    function sliceElement(el, start, end) {
      var clone = el.cloneNode(false);
      if (end <= start) return clone;
      var full = el.textContent || '';
      var a = start === 0 ? [el, 0] : locate(el, start);
      var b = end >= full.length ? [el, el.childNodes.length] : locate(el, end);
      var range = document.createRange();
      range.setStart(a[0], a[1]);
      range.setEnd(b[0], b[1]);
      clone.appendChild(range.cloneContents());
      return clone;
    }
    function splitInline(el, append) {
      append = append || bodyAppend;
      var text = el.textContent || '';
      var hasMedia = !!(el.querySelector && el.querySelector('img,svg,video,canvas,table,figure,pre,hr'))
        || /^(IMG|SVG|VIDEO|CANVAS)$/.test(el.tagName);
      if (!/\S/.test(text) || hasMedia) {
        if (el.parentNode) el.parentNode.removeChild(el);
        append(el);
        if (!fits()) shrinkMedia(el);
        return;
      }
      if (el.parentNode) el.parentNode.removeChild(el);
      var remaining = el;
      var usedPage = null;
      var emitted = false;
      var isPre = el.tagName === 'PRE';
      while (remaining && /\S/.test(remaining.textContent || '')) {
        if (pieceFits(remaining, append)) {
          if (el.tagName === 'LI' && emitted) hideMarker(remaining);
          append(remaining);
          return;
        }
        var full = remaining.textContent || '';
        var ends = isPre ? preBoundaries(full) : textBoundaries(full);
        if (!ends.length) { append(remaining); return; }
        var lo = 0, hi = ends.length - 1, best = -1;
        while (lo <= hi) {
          var mid = (lo + hi) >> 1;
          if (pieceFits(sliceElement(remaining, 0, ends[mid]), append)) { best = mid; lo = mid + 1; }
          else hi = mid - 1;
        }
        if (best < 0 && isPre && usedPage !== current) {
          var altEnds = textBoundaries(full);
          if (altEnds.length && altEnds[altEnds.length - 1] !== ends[ends.length - 1]) {
            ends = altEnds; lo = 0; hi = ends.length - 1; best = -1;
            while (lo <= hi) {
              var mid2 = (lo + hi) >> 1;
              if (pieceFits(sliceElement(remaining, 0, ends[mid2]), append)) { best = mid2; lo = mid2 + 1; }
              else hi = mid2 - 1;
            }
          }
        }
        if (best < 0) {
          if (usedPage === current) { newPage(); continue; }
          best = 0;
        }
        var cut = ends[best];
        var piece = sliceElement(remaining, 0, cut);
        if (el.tagName === 'LI' && emitted) hideMarker(piece);
        append(piece);
        emitted = true;
        usedPage = current;
        remaining = sliceElement(remaining, cut, full.length);
        if (/\S/.test(remaining.textContent || '') && !fits()) newPage();
      }
    }
    function splitTable(table, outerAppend) {
      outerAppend = outerAppend || bodyAppend;
      var heads = [], cols = [], rows = [], feet = [];
      var k;
      for (k = 0; k < table.children.length; k++) {
        var part = table.children[k];
        if (part.tagName === 'THEAD') {
          for (var h = 0; h < part.children.length; h++) {
            if (part.children[h].tagName === 'TR') heads.push(part.children[h]);
          }
        } else if (part.tagName === 'TBODY') {
          for (var r = 0; r < part.children.length; r++) {
            if (part.children[r].tagName === 'TR') rows.push(part.children[r]);
          }
        } else if (part.tagName === 'TFOOT') {
          for (var f = 0; f < part.children.length; f++) {
            if (part.children[f].tagName === 'TR') feet.push(part.children[f]);
          }
        } else if (part.tagName === 'TR') {
          rows.push(part);
        } else {
          cols.push(part);
        }
      }
      if (table.parentNode) table.parentNode.removeChild(table);
      var tbody = null;
      var tablePage = null;
      function openTable() {
        var shell = table.cloneNode(false);
        for (var c = 0; c < cols.length; c++) shell.appendChild(cols[c].cloneNode(true));
        if (heads.length) {
          var thead = document.createElement('thead');
          for (var j = 0; j < heads.length; j++) thead.appendChild(heads[j].cloneNode(true));
          shell.appendChild(thead);
        }
        tbody = document.createElement('tbody');
        shell.appendChild(tbody);
        if (feet.length) {
          var tfoot = document.createElement('tfoot');
          for (var q = 0; q < feet.length; q++) tfoot.appendChild(feet[q].cloneNode(true));
          shell.appendChild(tfoot);
        }
        outerAppend(shell);
        tablePage = current;
      }
      function ensureTable() {
        if (!tbody || tablePage !== current) openTable();
        return tbody;
      }
      function appendRow(tr) { ensureTable().appendChild(tr); }
      function splitRow(row) {
        var templates = [];
        var remaining = [];
        for (var ci = 0; ci < row.children.length; ci++) {
          var cell = row.children[ci];
          if (cell.tagName === 'TD' || cell.tagName === 'TH') {
            templates.push(cell.cloneNode(false));
            remaining.push(cell.cloneNode(true));
          }
        }
        if (!templates.length) {
          appendRow(row.cloneNode(true));
          return;
        }
        function hasContent(cell) {
          return !!/\S/.test(cell.textContent || '')
            || !!(cell.querySelector && cell.querySelector('img,svg,video,canvas,table,figure,pre,hr'));
        }
        function anyLeft() {
          for (var z = 0; z < remaining.length; z++) if (hasContent(remaining[z])) return true;
          return false;
        }
        while (anyLeft()) {
          var tr = row.cloneNode(false);
          var j;
          for (j = 0; j < templates.length; j++) {
            var rem = remaining[j];
            var full = rem.textContent || '';
            var pieceCell;
            if (/\S/.test(full)) {
              var firstEnds = textBoundaries(full);
              pieceCell = sliceElement(rem, 0, firstEnds[0]);
            } else if (hasContent(rem)) {
              pieceCell = rem.cloneNode(true);
              remaining[j] = templates[j].cloneNode(false);
            } else {
              pieceCell = templates[j].cloneNode(false);
            }
            tr.appendChild(pieceCell);
          }
          appendRow(tr);
          for (j = 0; j < tr.children.length; j++) {
            var cellEl = tr.children[j];
            if (cellEl.querySelector && cellEl.querySelector('img,svg,video,canvas')) {
              shrinkMedia(cellEl, Math.max(24, bodyH - 80));
            }
          }
          for (j = 0; j < templates.length; j++) {
            var left = remaining[j];
            var text = left.textContent || '';
            if (!/\S/.test(text)) continue;
            var ends = textBoundaries(text);
            if (!ends.length) continue;
            var lo = 0, hi = ends.length - 1, best = 0;
            var cellNode = tr.children[j];
            while (lo <= hi) {
              var mid = (lo + hi) >> 1;
              var candidate = sliceElement(left, 0, ends[mid]);
              tr.replaceChild(candidate, cellNode);
              var okay = fits();
              tr.replaceChild(cellNode, candidate);
              if (okay) { best = mid; lo = mid + 1; } else hi = mid - 1;
            }
            if (best > 0) {
              var grown = sliceElement(left, 0, ends[best]);
              tr.replaceChild(grown, cellNode);
              remaining[j] = sliceElement(left, ends[best], text.length);
            } else {
              remaining[j] = sliceElement(left, ends[0], text.length);
            }
          }
          if (anyLeft()) {
            for (j = 0; j < tr.children.length; j++) {
              var rs = tr.children[j].getAttribute('rowspan');
              if (rs && rs !== '1') tr.children[j].setAttribute('rowspan', '1');
            }
            newPage();
          }
        }
      }
      openTable();
      for (k = 0; k < rows.length; k++) {
        var row = rows[k];
        var tb = ensureTable();
        tb.appendChild(row);
        if (fits()) continue;
        if (tb.childNodes.length > 1) {
          tb.removeChild(row);
          newPage();
          openTable();
          tb = tbody;
          tb.appendChild(row);
          if (fits()) continue;
        }
        tb.removeChild(row);
        splitRow(row);
      }
    }
    function splitChildren(el, outerAppend) {
      outerAppend = outerAppend || bodyAppend;
      var kids = [];
      var k;
      for (k = 0; k < el.childNodes.length; k++) kids.push(el.childNodes[k]);
      if (el.parentNode) el.parentNode.removeChild(el);
      var isOL = el.tagName === 'OL';
      var isLI = el.tagName === 'LI';
      var numbers = {};
      if (isOL) {
        var reversed = el.hasAttribute('reversed');
        var startAttr = parseInt(el.getAttribute('start'), 10);
        var liCount = 0;
        for (k = 0; k < kids.length; k++) {
          if (kids[k].nodeType === 1 && kids[k].tagName === 'LI') liCount++;
        }
        var nextNum = !isNaN(startAttr) ? startAttr : (reversed ? liCount : 1);
        for (k = 0; k < kids.length; k++) {
          if (kids[k].nodeType === 1 && kids[k].tagName === 'LI') {
            var valAttr = parseInt(kids[k].getAttribute('value'), 10);
            if (!isNaN(valAttr)) nextNum = valAttr;
            numbers[k] = nextNum;
            nextNum += reversed ? -1 : 1;
          }
        }
      }
      var currentNumber = 1;
      var shell = null, shellPage = null, shellCount = 0;
      function ensureShell() {
        if (!shell || shellPage !== current) {
          shell = el.cloneNode(false);
          if (isOL) shell.setAttribute('start', String(currentNumber));
          if (isLI && shellCount > 0) hideMarker(shell);
          outerAppend(shell);
          shellPage = current;
          shellCount++;
        }
        return shell;
      }
      function appendInShell(node) { ensureShell().appendChild(node); }
      for (k = 0; k < kids.length; k++) {
        var kid = kids[k];
        if (kid.nodeType === 3 && !/\S/.test(kid.nodeValue)) continue;
        if (isOL && kid.nodeType === 1 && kid.tagName === 'LI') currentNumber = numbers[k] || currentNumber;
        if (isBreak(kid)) {
          if (hasContent()) { newPage(); shell = null; shellPage = null; }
          continue;
        }
        var sh = ensureShell();
        var beforeKids = sh.childNodes.length;
        if (beforeKids > 0 && kid.nodeType === 1 && keepWithNext(kid)) {
          var nk = nextContent(kids, k);
          if (nk && nk.nodeType === 1) {
            sh.appendChild(kid);
            sh.appendChild(nk);
            var together = fits();
            sh.removeChild(nk);
            sh.removeChild(kid);
            if (!together) {
              newPage();
              shell = null; shellPage = null;
            }
          }
        }
        if (kid.nodeType === 1 && explicitBreak(kid, 'before') && hasContent()) {
          newPage();
          shell = null; shellPage = null;
        }
        sh = ensureShell();
        sh.appendChild(kid);
        var afterBreak = kid.nodeType === 1 && explicitBreak(kid, 'after');
        if (fits()) {
          if (afterBreak && hasContent()) { newPage(); shell = null; shellPage = null; }
          continue;
        }
        if (sh.childNodes.length > 1) {
          sh.removeChild(kid);
          newPage();
          shell = null; shellPage = null;
          sh = ensureShell();
          sh.appendChild(kid);
          if (fits()) {
            if (afterBreak && hasContent()) { newPage(); shell = null; shellPage = null; }
            continue;
          }
        }
        sh.removeChild(kid);
        if (!sh.childNodes.length && sh.parentNode) sh.parentNode.removeChild(sh);
        shell = null;
        shellPage = null;
        splitNode(kid, appendInShell);
        if (afterBreak && hasContent()) { newPage(); shell = null; shellPage = null; }
      }
    }
    function splitNode(node, append) {
      if (!node || node.nodeType !== 1) return;
      if (node.tagName === 'TABLE') { splitTable(node, append); return; }
      if (hasBlockChildren(node)) { splitChildren(node, append); return; }
      splitInline(node, append);
    }
    function place(node, next) {
      if (isBreak(node)) {
        if (hasContent()) newPage();
        return;
      }
      if (node.nodeType === 3 && !/\S/.test(node.nodeValue)) return;
      if (node.nodeType === 1 && explicitBreak(node, 'before') && hasContent()) newPage();
      var had = hasContent();
      if (had && node.nodeType === 1 && keepWithNext(node) && next && next.nodeType === 1) {
        current.body.appendChild(node);
        current.body.appendChild(next);
        var pairFits = fits();
        current.body.removeChild(next);
        current.body.removeChild(node);
        if (!pairFits) { newPage(); had = false; }
      }
      current.body.appendChild(node);
      var afterBreak = node.nodeType === 1 && explicitBreak(node, 'after');
      if (fits()) {
        if (afterBreak && hasContent()) newPage();
        return;
      }
      if (!had) {
        splitNode(node);
        if (afterBreak && hasContent()) newPage();
        return;
      }
      var prev = node.previousSibling;
      while (prev && prev.nodeType === 3 && !/\S/.test(prev.nodeValue)) prev = prev.previousSibling;
      if (prev && prev.nodeType === 1 && keepWithNext(prev)) {
        splitNode(node);
        if (afterBreak && hasContent()) newPage();
        return;
      }
      current.body.removeChild(node);
      newPage();
      current.body.appendChild(node);
      if (fits()) {
        if (afterBreak && hasContent()) newPage();
        return;
      }
      splitNode(node);
      if (afterBreak && hasContent()) newPage();
    }
    function dedupeIds() {
      if (!wrap) return;
      var seen = {};
      var els = wrap.querySelectorAll('[id]');
      var i;
      for (i = 0; i < els.length; i++) {
        var el = els[i], id = el.getAttribute('id');
        if (!id) continue;
        if (seen[id]) {
          var n = 2;
          while (seen[id + '-' + n]) n++;
          var next = id + '-' + n;
          seen[next] = true;
          el.setAttribute('id', next);
        } else seen[id] = true;
      }
      seen = {};
      var names = wrap.querySelectorAll('a[name]');
      for (i = 0; i < names.length; i++) {
        var a = names[i], nm = a.getAttribute('name');
        if (!nm) continue;
        if (seen[nm]) a.removeAttribute('name'); else seen[nm] = true;
      }
    }
    /** Fills each TOC entry's page span from the page its heading landed on. */
    function fillTocPages() {
      if (!wrap) return;
      var pageMap = {}, p, i;
      for (p = 0; p < pages.length; p++) {
        var ids = pages[p].body.querySelectorAll('[id]');
        for (i = 0; i < ids.length; i++) {
          var el = ids[i];
          if (el.closest && el.closest('.ad-toc')) continue;
          var id = el.getAttribute('id');
          if (id && !Object.prototype.hasOwnProperty.call(pageMap, id)) pageMap[id] = p;
        }
      }
      var start = typeof pageStart === 'number' && isFinite(pageStart) && pageStart > 0 ? pageStart : 1;
      var spans = wrap.querySelectorAll('.ad-toc-page');
      for (i = 0; i < spans.length; i++) {
        var span = spans[i];
        var li = span.parentNode;
        var link = li && li.querySelector ? li.querySelector('a[href^="#"]') : null;
        if (!link) { span.textContent = ''; continue; }
        var target = (link.getAttribute('href') || '').slice(1);
        var at = Object.prototype.hasOwnProperty.call(pageMap, target) ? pageMap[target] : null;
        span.textContent = at === null ? '' : String(start + at);
      }
    }
    function imagesReady() {
      if (!wrap) return true;
      var imgs = wrap.querySelectorAll('img');
      for (var i = 0; i < imgs.length; i++) {
        if (imgs[i] && !imgs[i].complete) return false;
      }
      return true;
    }
    // Images can load after the first pass. Keep their natural sizes and any size change in the
    // page layout, so a late load triggers a fresh pass instead of leaving clipped pages.
    var imageSizes = {};
    function imageKey(img) { return img.getAttribute('src') || ''; }
    function rememberImages(root) {
      if (!root || !root.querySelectorAll) return;
      var imgs = root.querySelectorAll('img');
      for (var n = 0; n < imgs.length; n++) {
        var img = imgs[n];
        if (!img || !img.complete || !img.naturalWidth || !img.naturalHeight) continue;
        var key = imageKey(img);
        if (key) imageSizes[key] = { w: img.naturalWidth, h: img.naturalHeight };
      }
    }
    function applyImageSizes(root) {
      if (!root || !root.querySelectorAll) return;
      var imgs = root.querySelectorAll('img');
      for (var n = 0; n < imgs.length; n++) {
        var img = imgs[n];
        if (!img || img.hasAttribute('width') || img.hasAttribute('height')) continue;
        var size = imageSizes[imageKey(img)];
        if (!size) continue;
        img.setAttribute('width', String(size.w));
        img.setAttribute('height', String(size.h));
      }
    }
    function imageStamp(root) {
      if (!root || !root.querySelectorAll) return '';
      var imgs = root.querySelectorAll('img'), out = [];
      for (var n = 0; n < imgs.length; n++) {
        var r = imgs[n].getBoundingClientRect ? imgs[n].getBoundingClientRect() : { width: 0, height: 0 };
        out.push(Math.round(r.width * 10) / 10 + 'x' + Math.round(r.height * 10) / 10);
      }
      return out.join(',');
    }
    var lastKey = null;
    var lastImageStamp = '';
    function watchImages(root) {
      if (!root || !root.querySelectorAll) return;
      var imgs = root.querySelectorAll('img');
      for (var n = 0; n < imgs.length; n++) {
        (function (img) {
          if (!img || img.complete) return;
          var settle = function () {
            if (!wrap || !wrap.contains(img)) return;
            rememberImages(wrap);
            if (imageStamp(wrap) !== lastImageStamp) render(true);
          };
          img.addEventListener('load', settle);
          img.addEventListener('error', settle);
        })(imgs[n]);
      }
    }
    function render(force) {
      var key = sourceLength + '|' + JSON.stringify(cfg);
      if (!force && wrap && lastKey === key && imagesReady() && imageStamp(wrap) === lastImageStamp) return;
      if (wrap) rememberImages(wrap);
      if (wrap && wrap.parentNode) wrap.parentNode.removeChild(wrap);
      wrap = document.createElement('div');
      wrap.className = 'print-pages';
      wrap.setAttribute('role', 'document');
      document.body.appendChild(wrap);
      pages = [];
      var sample = buildPage();
      wrap.appendChild(sample.el);
      bodyH = Math.max(1, innerH - sample.top.offsetHeight - sample.foot.offsetHeight);
      sample.body.style.height = bodyH + 'px';
      pages.push(sample);
      current = sample;
      var source = document.createElement('div');
      for (var sn = 0; sn < sourceNodes.length; sn++) source.appendChild(sourceNodes[sn].cloneNode(true));
      applyImageSizes(source);
      var nodes = Array.prototype.slice.call(source.childNodes);
      var i;
      for (i = 0; i < nodes.length; i++) place(nodes[i], nextContent(nodes, i));
      while (pages.length > 1 && !pages[pages.length - 1].body.childNodes.length) {
        var last = pages.pop();
        last.el.parentNode.removeChild(last.el);
      }
      dedupeIds();
      fillTocPages();
      for (i = 0; i < pages.length; i++) {
        if (showsPageNumber(i)) pages[i].number.textContent = pageLabel(i, pages.length);
        else pages[i].number.textContent = '';
        pages[i].el.setAttribute('aria-label', 'Page ' + (i + 1) + ' of ' + pages.length);
      }
      fitPage();
      lastKey = key;
      lastImageStamp = imageStamp(wrap);
      watchImages(wrap);
    }
    render(true);
    window.addEventListener('load', function () { render(true); });
    window.addEventListener('beforeprint', function () { render(false); });
    window.addEventListener('resize', fitPage);
  }

  // The editor calls the paginator on its own print window; tests use the same function.
  AuroraDocs._printPaginate = printPaginate;

  /** The paged document shared by print and print preview. */
  P._printDocument = function (preview) {
    var cfg = this._printConfig();
    var self = this;
    var title = escapeText(this.options.title || this.options.id || document.title || 'AuroraDocs');
    var html = this.getHTML();
    function expandSpec(value) {
      var spec = value && typeof value === 'object'
        ? { left: value.left, center: value.center, right: value.right }
        : { left: '', center: value, right: '' };
      return { left: self._printTokens(spec.left == null ? '' : spec.left, cfg),
        center: self._printTokens(spec.center == null ? '' : spec.center, cfg),
        right: self._printTokens(spec.right == null ? '' : spec.right, cfg) };
    }
    function specHasText(spec) { return !!(spec && (spec.left || spec.center || spec.right)); }
    function compactSpec(spec) {
      if (!spec.left && !spec.right) return spec.center;
      return spec;
    }
    function slotsHtml(spec) {
      if (!spec) return '';
      if (!spec.left && !spec.right) return escapeText(spec.center || '');
      return '<span class="print-slot print-slot-left">' + escapeText(spec.left) + '</span>'
        + '<span class="print-slot print-slot-center">' + escapeText(spec.center) + '</span>'
        + '<span class="print-slot print-slot-right">' + escapeText(spec.right) + '</span>';
    }
    function buildOverride(raw) {
      if (!raw || typeof raw !== 'object') return null;
      var out = null;
      if (Object.prototype.hasOwnProperty.call(raw, 'header')) {
        out = out || {};
        out.header = compactSpec(expandSpec(raw.header));
      }
      if (Object.prototype.hasOwnProperty.call(raw, 'footer')) {
        out = out || {};
        out.footer = compactSpec(expandSpec(raw.footer));
      }
      if (Object.prototype.hasOwnProperty.call(raw, 'pageNumbers')) {
        out = out || {};
        out.pageNumbers = raw.pageNumbers !== false;
      }
      return out;
    }
    var headerValue = cfg.header;
    var headerSpec = expandSpec(headerValue);
    if (!specHasText(headerSpec) && cfg.title) headerSpec = expandSpec('{title}');
    var footerSpec = expandSpec(cfg.footer);
    var firstData = buildOverride(cfg.firstPage);
    var evenData = buildOverride(cfg.evenPage);
    var wmCss = ".ad-watermark{position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;overflow:hidden;pointer-events:none;user-select:none;opacity:.14;-webkit-print-color-adjust:exact;print-color-adjust:exact}.ad-watermark-text{display:block;font-family:sans-serif;font-weight:700;line-height:1.1;letter-spacing:.04em;white-space:nowrap;color:inherit}.ad-watermark-logo{display:block;width:auto;height:auto;max-width:min(40vw,320px);max-height:40vh;object-fit:contain}.ad-watermark-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:repeat(3,minmax(0,1fr));width:100%;height:100%;align-items:center;justify-items:center;gap:16px 24px}.ad-watermark-cell{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;max-width:100%;min-width:0}@media print{.ad-watermark.ad-watermark{position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;-webkit-print-color-adjust:exact;print-color-adjust:exact}.ad-watermark .ad-watermark-grid{break-inside:avoid}}";
    var css = '@page{size:' + cfg.pageSize + ';margin:' + cfg.margin + '}' +
      'body{font:16px/1.5 system-ui,sans-serif;margin:0;color:#000;overflow-wrap:anywhere;word-break:break-word}' +
      'table{border-collapse:collapse}td,th{border:1px solid #888;padding:4px}th{text-align:start}' +
      'img{max-width:100%}hr{border:0;border-top:1px solid #888}hr.page-break{border:0;break-after:page;page-break-after:always;height:0;margin:0}' +
      '.page-break-before,.break-before,[data-page-break="before"],[data-page-break="both"]{break-before:page;page-break-before:always}' +
      '.page-break-after,.break-after,[data-page-break="after"],[data-page-break="both"]{break-after:page;page-break-after:always}' +
      'pre{white-space:pre-wrap;background:#f3f4f6;padding:8px;break-inside:avoid}' +
      'blockquote{border-left:3px solid #888;margin-left:0;padding-left:1em;break-inside:avoid}h1,h2,h3,h4,h5,h6{break-after:avoid}' +
      // PDF bookmarks, so a printed PDF keeps a navigable outline (Chrome and Firefox read these).
      'h1{bookmark-level:1}h2{bookmark-level:2}h3{bookmark-level:3}h4{bookmark-level:4}h5{bookmark-level:5}h6{bookmark-level:6}' +
      'tr,img{break-inside:avoid}thead{display:table-header-group}' +
      '.footnotes{break-inside:auto;border-top:1px solid #888;margin-top:1.5em;font-size:.9em}' +
      '.footnotes li{break-inside:avoid;white-space:pre-line}' +
      '.footnotes li a[href*="fnref-"]{display:none}' +
      '.footnote-ref a{text-decoration:none;color:inherit}' +
      '.docx-header,.docx-footer{border:1px solid #bbb;padding:.5em;margin:.5em 0;font-size:.9em}' +
      '.docx-comment{background:#fff3b0}.docx-del{text-decoration:line-through;color:#b00}.docx-ins{text-decoration:underline}' +
      '.running{position:fixed;left:0;right:0;color:#555;font:10px system-ui,sans-serif;display:none}' +
      '.running-top{top:0}.running-bottom{bottom:0}' +
      '.print-page{box-sizing:border-box;overflow:hidden;background:#fff;break-after:page;page-break-after:always}' +
      '.print-page:last-child{break-after:auto;page-break-after:auto}' +
      '.print-page-body{overflow:hidden}' +
      '.print-page .running{display:block;position:static;left:auto;right:auto}' +
      '.print-page .running:empty{display:none}' +
      '.print-page .running.has-slots{display:grid;grid-template-columns:1fr auto 1fr;gap:12px;align-items:baseline;direction:ltr}' +
      '.print-slot-left{grid-column:1;text-align:start}.print-slot-center{grid-column:2;text-align:center}.print-slot-right{grid-column:3;text-align:end}' +
      '.print-page-footer{display:flex;align-items:baseline;gap:12px;color:#555;font:10px system-ui,sans-serif}' +
      '.print-page-footer .running-bottom{flex:1 1 auto}' +
      '.print-page-number{flex:none;white-space:nowrap;text-align:end}' +
      '.print-page-number:empty{display:none}' +
      '@media screen{.print-pages{padding:16px 0;background:#e5e7eb;zoom:var(--print-fit,1)}.print-page{margin:0 auto 16px;box-shadow:0 1px 4px rgba(0,0,0,.2)}}' +
      '.preview-bar{display:flex;gap:8px;align-items:center;padding:10px 16px;background:#f3f4f6;border-bottom:1px solid #ccc;font:13px system-ui,sans-serif}' +
      '.preview-bar button{padding:6px 14px;border:1px solid #888;border-radius:5px;background:#fff;cursor:pointer}' +
      // The saved markup can carry the plugin blocks; the print window has no editor stylesheet.
      '.ad-tabs{position:relative;display:flex;flex-wrap:wrap;align-items:flex-start;border:1px solid #bbb;border-radius:6px;margin:10px 0;padding:8px}' +
      '.ad-tab{display:contents}' +
      '.ad-tab>input[type="radio"]{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}' +
      '.ad-tab>label{display:inline-block;padding:4px 10px;margin:0 4px 6px 0;border:1px solid #bbb;border-radius:5px}' +
      '.ad-tab>input[type="radio"]:checked+label{background:#444;border-color:#444;color:#fff}' +
      '.ad-tab>.ad-tab-panel{order:1;flex:1 0 100%;min-width:0;display:none;border-top:1px solid #bbb;margin-top:2px;padding-top:6px}' +
      '.ad-tab>input[type="radio"]:checked~.ad-tab-panel{display:block}' +
      '.ad-gallery{margin:10px 0}' +
      '.ad-gallery-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px}' +
      '.ad-gallery-item{margin:0}' +
      '.ad-gallery-item img{display:block;max-width:100%;height:auto}' +
      '.ad-gallery-item figcaption,.ad-gallery>.ad-gallery-caption{margin-top:4px;font-size:.875em;color:#555;text-align:start}' +
      'figure{margin:0}figure,.ad-gallery,.ad-tabs{break-inside:avoid}' +
      '.ad-toc{margin:10px 0}.ad-toc-list{list-style:none;padding-left:0;margin:0}' +
      '.ad-toc-list li{display:flex;align-items:baseline;gap:8px}' +
      '.ad-toc-list li+li{margin-top:4px}' +
      '.ad-toc-list a{flex:1 1 auto;min-width:0;color:inherit;text-decoration:none}' +
      '.ad-toc-page{flex:none;white-space:nowrap;text-align:end}.ad-toc-page:empty{display:none}' +
      '@media print{.preview-bar{display:none}body{margin:0}.running{display:block}}' +
      wmCss;
    var bar = preview ? '<div class="preview-bar"><strong>' + escapeText(this.t('printPreview')) + '</strong><button type="button" id="print-preview-button">' + escapeText(this.t('printNow')) + '</button></div>' : '';
    var running = '<div class="running running-top" aria-hidden="true">' + slotsHtml(headerSpec) + '</div>' +
      '<div class="running running-bottom" aria-hidden="true">' + slotsHtml(footerSpec) + '</div>';
    // A table-of-contents block needs the pager even with no header, footer or page number,
    // because each entry takes the page its heading lands on.
    var hasToc = false;
    try {
      var tocProbe = document.createElement('div');
      AuroraDocs.setHTML(tocProbe, html);
      hasToc = !!(tocProbe.querySelector && tocProbe.querySelector('.ad-toc-page'));
    } catch (e) { hasToc = false; }
    var needPager = cfg.pageNumbers || specHasText(headerSpec) || specHasText(footerSpec) || hasToc
      || !!(cfg.firstPage && (cfg.firstPage.header !== undefined || cfg.firstPage.footer !== undefined || cfg.firstPage.pageNumbers === true))
      || !!(cfg.evenPage && (cfg.evenPage.header !== undefined || cfg.evenPage.footer !== undefined
        || cfg.evenPage.pageNumbers === true));
    this._printPagerData = needPager ? {
      pageSize: cfg.pageSize, margin: cfg.margin, header: compactSpec(headerSpec), footer: compactSpec(footerSpec),
      pageNumbers: cfg.pageNumbers, pageNumberFormat: cfg.pageNumberFormat, pageNumberStart: cfg.pageNumberStart,
      firstPage: firstData, evenPage: evenData
    } : null;
    var lang = escapeText(this.options.lang || 'en');
    var dir = '';
    try {
      var editableDir = this.editable && this.editable.getAttribute ? this.editable.getAttribute('dir') : '';
      if (editableDir === 'rtl' || editableDir === 'auto') dir = editableDir;
      else if (!editableDir && this.editable && window.getComputedStyle(this.editable).direction === 'rtl') dir = 'rtl';
    } catch (e) { dir = ''; }
    var meta = '<meta name="generator" content="AuroraDocs">'
      + (cfg.author ? '<meta name="author" content="' + escapeText(cfg.author) + '">' : '');
    // Relative pictures and links in the saved document resolve against the editor's page.
    var base = '';
    try { base = '<base href="' + escapeText(location.href.replace(/[?#].*$/, '')) + '">'; } catch (e) { base = ''; }
    return '<!doctype html><html lang="' + lang + '"' + (dir ? ' dir="' + dir + '"' : '')
      + '><head><meta charset="utf-8">' + base + meta + '<title>' + title + '</title><style>' + css
      + '</style></head><body>' + bar + running + '<div id="print-content">' + html + '</div></body></html>';
  };

  /** Runs the print paginator and preview Print button on a window the editor opened. */
  P._applyPrintPager = function (w) {
    if (!w || !w.document) return false;
    var d = w.document;
    if (typeof d.getElementById === 'function') {
      var button = d.getElementById('print-preview-button');
      if (button && !button._auroraPrintBound) {
        button._auroraPrintBound = true;
        button.addEventListener('click', function () { if (typeof w.print === 'function') w.print(); });
      }
    }
    if (!this._printPagerData || !d.body || typeof d.getElementById !== 'function') return false;
    printPaginate(w, this._printPagerData);
    return true;
  };

  /** Prints only the editor content in a clean window. options.preview opens the preview instead. */
  P.print = function (opts) {
    if (opts && opts.preview) return this.printPreview();
    var w = window.open('', '_blank', 'width=800,height=900');
    if (w) w.opener = null;
    if (!w) { this.notify(this.t('printBlocked') || 'Pop-up blocked', 'error'); return; }
    var doc = w.document;
    doc.open(); doc.write(AuroraDocs.html(this._printDocument(false))); doc.close();
    this._applyPrintPager(w);
    // Wait for the page and its pictures before printing, so the page breaks are final.
    var printed = false;
    var finish = function () {
      if (printed) return;
      printed = true;
      if (typeof w.focus === 'function') w.focus();
      if (typeof w.print === 'function') w.print();
    };
    var d = w.document || {};
    var pendingImages = function () {
      var imgs = d.images;
      if (!imgs || !imgs.length) return false;
      for (var i = 0; i < imgs.length; i++) if (imgs[i] && !imgs[i].complete) return true;
      return false;
    };
    if (!w.addEventListener || (d.readyState === 'complete' && !pendingImages())) { finish(); return; }
    var started = Date.now();
    var waiting = false;
    var check = function () {
      if (waiting) return;
      if (d.readyState === 'complete' && !pendingImages()) { waiting = true; finish(); return; }
      if (Date.now() - started > 1500) { waiting = true; finish(); return; }
      setTimeout(check, 30);
    };
    w.addEventListener('load', check);
    check();
  };

  /** A page-aware preview in a clean window; the Print button there opens the browser dialog. */
  P.printPreview = function () {
    var w = window.open('', '_blank', 'width=900,height=1000');
    if (w) w.opener = null;
    if (!w) { this.notify(this.t('printBlocked') || 'Pop-up blocked', 'error'); return null; }
    var doc = w.document;
    doc.open(); doc.write(AuroraDocs.html(this._printDocument(true))); doc.close();
    this._applyPrintPager(w);
    if (typeof w.focus === 'function') w.focus();
    return w;
  };

  function escapeText(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /**
   * Finds `trigger` before the caret in its text node. Returns `{ node, start, end, query }` where
   * `query` is the text after the trigger, or null when the trigger is missing, inside a word, or
   * followed by whitespace.
   */
  function triggerQuery(ed, trigger) {
    if (!trigger) return null;
    var sel = ed._currentRange();
    if (!sel || !sel.collapsed) return null;
    var node = sel.startContainer;
    if (node.nodeType !== 3) return null;
    var before = node.data.slice(0, sel.startOffset);
    var idx = before.lastIndexOf(trigger);
    if (idx < 0) return null;
    var q = before.slice(idx + trigger.length);
    if (/\s/.test(q)) return null;
    if (idx > 0 && !/\s/.test(before.charAt(idx - 1))) return null;
    return { node: node, start: idx, end: sel.startOffset, query: q };
  }

  var chunkLoads = {};
  var CHUNK_TIMEOUT_MS = 15000;

  /**
   * Loads one lazy plugin chunk, once. Resolves the global the chunk registers; rejects when the
   * script fails, does not register it, or does not finish within `timeout` milliseconds (default
   * 15000). A failed or timed-out script is removed and forgotten, so a later call retries the
   * same URL. A page that already has the global (the full bundle) fetches nothing.
   */
  function loadChunk(url, globalName, timeout) {
    if (!globalName) return Promise.reject(new Error('chunk global name is required'));
    if (window[globalName]) return Promise.resolve(window[globalName]);
    if (!url) return Promise.reject(new Error('no chunk URL'));
    if (chunkLoads[url]) return chunkLoads[url];
    var wait = Number(timeout) > 0 ? Number(timeout) : CHUNK_TIMEOUT_MS;
    var timer = 0;
    var promise = new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = typeof AuroraDocs.scriptURL === 'function' ? AuroraDocs.scriptURL(url) : url;
      var settled = false;
      function settle() {
        settled = true;
        clearTimeout(timer);
      }
      function fail(message) {
        if (settled) return;
        settle();
        delete chunkLoads[url];
        if (script.parentNode) script.parentNode.removeChild(script);
        reject(new Error(message));
      }
      script.onload = function () {
        if (settled) return;
        if (!window[globalName]) return fail('chunk did not register ' + globalName);
        settle();
        delete chunkLoads[url];
        resolve(window[globalName]);
      };
      script.onerror = function () { fail('chunk failed to load'); };
      timer = setTimeout(function () { fail('chunk load timed out'); }, wait);
      document.head.appendChild(script);
    });
    chunkLoads[url] = promise;
    return promise;
  }

  /* ---------- autosave ---------- */

  /**
   * options.autosave = { interval } in milliseconds (default 30000), or a truthy value for the default.
   * The save goes to the editor's own save option (save.url), not to a URL in this object.
   * Saves only when the content changed since the last save. Uses save() so the dirty state
   * and save events behave as for a manual save.
   */
  P._startAutosave = function () {
    // A form submit saves and leaves the page: an interval would reload it over and over.
    if (this._saveVia && this._saveVia() === 'button') return;
    var cfg = this.options.autosave;
    if (!cfg) return;
    var self = this;
    var base = (cfg && cfg.interval) || 30000;
    var failures = 0;
    var inFlight = false;
    // Each tick checks the editor and saves only when it changed. A tick is skipped while a save
    // is still in flight, and after a failure the wait doubles (up to 5 minutes), so a server that
    // is down is not hit every interval.
    function tick() {
      if (inFlight || !self._dirty || self._readOnly || self.mode === 'code') { schedule(); return; }
      inFlight = true;
      self.save().then(function () { failures = 0; }, function () {
        failures++;
        self.notify(self.t('autosaveFailed') || 'Autosave failed', 'error');
      }).then(function () { inFlight = false; schedule(); });
    }
    function schedule() {
      if (self._destroyed) return;
      var wait = failures ? Math.min(base * Math.pow(2, failures), 300000) : base;
      self._autosaveTimer = setTimeout(tick, wait);
    }
    schedule();
    this.on && this.on('destroy', function () { clearTimeout(self._autosaveTimer); });
  };

  /* ---------- draft recovery ---------- */

  /**
   * options.drafts keeps a local copy of unsaved content, so a reload, crash or closed tab does
   * not lose work. null (the default) is off. true turns it on with the defaults below.
   *
   *   storage  'local' (localStorage, survives a browser restart) or 'session' (this tab only)
   *   key      storage key; default 'auroradocs:draft:' + options.id, the container's
   *            data-draft-id, its id, or (for a container with no id) its position in the page
   *   interval milliseconds after the last edit before the copy is written (default 800)
   *   restore  'prompt' shows a Restore / Discard banner on load, 'auto' restores at once,
   *            false only records the draft (use draft() and restoreDraft() yourself)
   *   maxBytes largest copy to store, in characters (default 2 MB). Above it the write is refused
   *            before it can hit the browser quota, so a huge document cannot fill storage with
   *            a copy that would fail to save silently.
   *
   * The copy is the sanitised HTML, and restoring it runs it through the sanitiser again, so a
   * draft cannot introduce markup the editor would refuse. A successful save clears it.
   */
  P._draftConfig = function () {
    var cfg = this.options.drafts;
    if (!cfg) return null;
    var o = cfg === true ? {} : cfg;
    return {
      storage: o.storage === 'session' ? 'session' : 'local',
      key: o.key || null,
      interval: o.interval > 0 ? o.interval : 800,
      restore: o.restore === undefined ? 'prompt' : o.restore,
      maxBytes: o.maxBytes > 0 ? o.maxBytes : 2 * 1024 * 1024
    };
  };

  P._draftKey = function () {
    var cfg = this._draftConfig();
    if (!cfg) return null;
    if (cfg.key) return cfg.key;
    // options.id defaults to the generated instance name (aurora-1, aurora-2, …), which is stable
    // within a page but shifts if editors are created conditionally. The container's own id, the
    // data-draft-id the page gave it, or (for a host with neither) its position in the page, is
    // the stable name a reload can find again.
    return 'auroradocs:draft:' + (this._draftId || this.ns);
  };

  /** The storage object, or null when storage is unavailable (private mode, a blocked cookie jar). */
  P._draftStore = function () {
    var cfg = this._draftConfig();
    if (!cfg) return null;
    try {
      return cfg.storage === 'session' ? window.sessionStorage : window.localStorage;
    } catch (e) {
      return null;
    }
  };

  /** The stored draft as { html, at }, or null. Never throws: unreadable storage reads as no draft. */
  P.draft = function () {
    var store = this._draftStore();
    if (!store) return null;
    try {
      var raw = store.getItem(this._draftKey());
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || typeof data.html !== 'string' || typeof data.at !== 'number') return null;
      return { html: data.html, at: data.at, markup: typeof data.markup === 'string' ? data.markup : null };
    } catch (e) {
      return null;
    }
  };

  /**
   * Writes the draft now. Returns false when drafts are off, the document is over maxBytes, or
   * storage refuses the write. draftError() says which, so a host can tell a full quota from a
   * document that is simply too large for a copy to be worth keeping.
   */
  P.saveDraft = function () {
    var cfg = this._draftConfig();
    if (!cfg) return false;   // drafts are off: not a failure, so draftError() stays null
    var store = this._draftStore();
    if (!store) { this._draftError = 'unavailable'; return false; }
    // The profile is part of the copy: restoring it later can tell a draft written as rich HTML
    // from one written in the profile the editor is in now, instead of guessing from the content.
    var payload = JSON.stringify({ html: this.getHTML(), at: Date.now(), markup: this.markup, version: AuroraDocs.VERSION });
    // Measured in characters rather than bytes: the limit is a guard against filling the origin's
    // storage, and this is the cheapest conservative approximation available synchronously.
    if (payload.length > cfg.maxBytes) {
      this._draftError = 'too-large';
      this._warnDraft('too-large');
      return false;
    }
    try {
      store.setItem(this._draftKey(), payload);
      this._draftError = null;
      this._draftWarned = null;
      return true;
    } catch (e) {
      this._draftError = 'quota';
      this._warnDraft('quota');
      return false;
    }
  };

  /** Why the last saveDraft() failed: 'too-large' | 'quota' | 'unavailable', or null. */
  P.draftError = function () { return this._draftError || null; };

  /** Tells the writer once per cause, instead of on every debounced retry. */
  P._warnDraft = function (reason) {
    if (this._draftWarned === reason) return;
    this._draftWarned = reason;
    this.notify(this.t(reason === 'too-large' ? 'draftTooLarge' : 'draftStorageFull'), 'error', 8000);
  };

  /** Removes the stored draft. */
  P._clearDraft = function () {
    var store = this._draftStore();
    this._dismissDraftNotice();
    if (!store) return;
    try { store.removeItem(this._draftKey()); } catch (e) { /* storage may be read-only */ }
  };

  P._dismissDraftNotice = function () {
    if (this._draftNotice && this._draftNotice.parentNode) this._draftNotice.parentNode.removeChild(this._draftNotice);
    this._draftNotice = null;
  };

  /**
   * Applies the stored draft. Returns false when there is none, or when the restore was refused.
   * The content is sanitised again and written in the current profile.
   */
  P.restoreDraft = function (opts) {
    var d = this.draft();
    if (!d) return false;
    var quiet = !!(opts && opts.quiet);
    // A draft can be richer than the profile the editor is in now (the host changed `markup`
    // between sessions, or the draft predates a switch). Writing it converts the copy, and the
    // debounced save then replaces the stored draft with the converted one, so ask first or say
    // what the restore drops instead of flattening the draft silently.
    if (!quiet && this._lossesIn(d.html, this.markup)) {
      if (this.options.confirmMarkup === 'dialog' && typeof this.requestMarkup === 'function') {
        // The switch dialog is the place to ask: it names both profiles and can switch back.
        this.requestMarkup(d.markup || 'html').then(function (ok) {
          if (ok) this.restoreDraft({ quiet: true });
        }.bind(this));
        return true;
      }
      if (this.options.confirmMarkup) {
        if (typeof window.confirm === 'function' && !window.confirm(this.t('draftMarkupConfirm'))) return false;
      } else {
        this.notify(this.t('draftMarkupWarn'), 'error', 10000);
      }
    }
    this.setHTML(d.html, { quiet: true });
    this._dismissDraftNotice();
    this.notify(this.t('draftRestored'), 'ok');
    return true;
  };

  /** Forgets the stored draft. */
  P.discardDraft = function () {
    this._clearDraft();
    this.notify(this.t('draftDiscarded'), 'ok');
  };

  P._showDraftNotice = function (d) {
    if (this._draftNotice || !this.root) return;
    var self = this;
    var when = '';
    try { when = new Date(d.at).toLocaleString(); } catch (e) { when = ''; }
    var text = this.t('draftFound') + (when ? ' \u00b7 ' + when : '');
    var restore = make('button', { type: 'button', class: 'aurora-draft-restore', text: this.t('draftRestore') });
    var discard = make('button', { type: 'button', class: 'aurora-draft-discard', text: this.t('draftDiscard') });
    restore.addEventListener('click', function () { self.restoreDraft(); });
    discard.addEventListener('click', function () { self.discardDraft(); });
    var box = make('div', { class: 'aurora-draft', role: 'status' }, [
      make('span', { class: 'aurora-draft-text', text: text }), restore, discard
    ]);
    this._draftNotice = box;
    this.root.insertBefore(box, this.root.firstChild);
  };

  /** Called once at init: starts the debounced writes and offers an existing draft. */
  P._startDrafts = function () {
    var cfg = this._draftConfig();
    if (!cfg) return;
    var self = this;
    var timer = null;
    this.on('change', function () {
      clearTimeout(timer);
      timer = setTimeout(function () { if (!self._destroyed) self.saveDraft(); }, cfg.interval);
    });
    this.on('destroy', function () { clearTimeout(timer); });

    // Another tab writing this document's draft would be silently overwritten by the next autosave
    // here. Only local storage is shared between tabs, and only unsaved work is worth warning about.
    if (cfg.storage === 'local' && typeof window !== 'undefined') {
      var draftKey = this._draftKey();
      var onStorage = function (e) {
        if (self._destroyed || e.key !== draftKey || !self.isDirty()) return;
        self.notify(self.t('draftOtherTab'), 'error', 8000);
      };
      window.addEventListener('storage', onStorage);
      this.on('destroy', function () { window.removeEventListener('storage', onStorage); });
    }

    var d = this.draft();
    if (!d) return;
    // A copy that matches the content on the page is not worth offering, and restoring it would
    // mark an unchanged document dirty. Drop it and move on.
    if (d.html === this.getHTML()) { this._clearDraft(); return; }
    if (cfg.restore === 'auto') { this.restoreDraft(); return; }
    if (cfg.restore === 'prompt') this._showDraftNotice(d);
  };

  /* ---------- special characters and emoji ---------- */

  /** Lower-case, accent-folded text for emoji search (composed and decomposed accents agree). */
  function foldEmoji(value) {
    var s = String(value == null ? '' : value).toLowerCase();
    try { if (s.normalize) s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (err) { /* old engine */ }
    return s;
  }

  /** Turns a shortcode such as :thumbs_up: into search words ("thumbs up"). */
  function foldEmojiQuery(value) {
    var s = foldEmoji(String(value == null ? '' : value).trim());
    if (s.charAt(0) === ':') s = s.replace(/^:+|:+$/g, '');
    return s.replace(/_+/g, ' ');
  }

  /** The picker category for an EMOJI row; objects also cover travel, places and activities. */
  function emojiCat(i) {
    if (i <= 3 || (i >= 20 && i <= 31) || (i >= 192 && i <= 199)) return 'faces';
    if (i === 4 || i === 5 || (i >= 32 && i <= 41) || (i >= 44 && i <= 68) || (i >= 200 && i <= 202)) return 'hands';
    if (i === 7 || (i >= 76 && i <= 97) || (i >= 113 && i <= 122) || (i >= 203 && i <= 208)) return 'nature';
    if ((i >= 98 && i <= 103) || (i >= 209 && i <= 213)) return 'food';
    if ((i >= 173 && i <= 191) || (i >= 69 && i <= 75) || [8, 9, 10, 11, 18, 19, 42, 43].indexOf(i) >= 0) return 'symbols';
    return 'objects';
  }

  P._charPopover = function () {
    var self = this;
    var lang = this.options.lang;
    // A host can give each editor its own tone and recent list by setting a prefix.
    // An empty string, null or false turns local storage off and keeps the lists in memory.
    var prefixOpt = this.options.charStoragePrefix;
    if (prefixOpt === undefined) prefixOpt = 'auroradocs';
    var prefix = prefixOpt ? String(prefixOpt) : '';
    var store = null;
    if (prefix) {
      try { store = window.localStorage || null; } catch (err) { store = null; }
    }
    var memoryRecent = this._charRecent || (this._charRecent = []);
    var wrap = make('div', { class: 'aurora-chars' });
    var head = make('div', { class: 'aurora-chars-head' });
    wrap.appendChild(head);
    var search = make('input', {
      type: 'search', class: 'aurora-chars-search',
      placeholder: this.t('emojiSearchPlaceholder'), 'aria-label': this.t('emojiSearch')
    });
    head.appendChild(search);
    var TONE_KEY = prefix + '.emoji-tone';
    var RECENT_KEY = prefix + '.recent-chars';
    var storedTone = null;
    if (store) {
      try { storedTone = store.getItem(TONE_KEY); } catch (err) { /* storage can be disabled */ }
    } else if (this._charTone !== undefined) {
      storedTone = this._charTone;
    }
    var tone = null;
    if (storedTone !== null) {
      TONES.forEach(function (entry) { if (entry.mod === storedTone) tone = storedTone; });
    }
    function toneIndex() {
      var want = tone === null ? '' : tone;
      for (var i = 0; i < TONES.length; i++) if (TONES[i].mod === want) return i;
      return 0;
    }
    function items(rows, special) {
      return rows.map(function (row, idx) {
        var extra = lang === 'de' && DE_KEYWORDS[row[0]] ? ' ' + DE_KEYWORDS[row[0]] : '';
        var name = lang === 'de' ? row[2] : row[1];
        var item = {
          ch: row[0], name: name, keywords: (row[3] || '') + extra,
          cat: special ? 'special' : emojiCat(idx)
        };
        item.shortcode = foldEmoji(name).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
        return item;
      });
    }
    var emojiItems = items(EMOJI, false);
    var specialItems = items(SPECIAL, true);
    var byChar = {};
    emojiItems.concat(specialItems).forEach(function (item) { byChar[item.ch] = item; });
    function recentItem(ch) {
      if (byChar[ch]) return byChar[ch];
      for (var base in byChar) {
        if (!Object.prototype.hasOwnProperty.call(byChar, base) || !TONE_CAPABLE[base]) continue;
        for (var ti = 1; ti < TONES.length; ti++) {
          if (toneChar(base, TONES[ti].mod) === ch) {
            return { ch: ch, name: byChar[base].name, keywords: byChar[base].keywords, toneBase: base };
          }
        }
      }
      return null;
    }
    function charFor(item) {
      // A recent toned character keeps its saved tone until a tone button is used.
      if (item.toneBase) return tone === null ? item.ch : toneChar(item.toneBase, tone);
      return toneChar(item.ch, tone);
    }
    var allEntries = [];
    var toneButtons = [];
    var toneRow = make('div', { class: 'aurora-chars-tone', role: 'group', 'aria-label': this.t('emojiTone') });
    toneRow.appendChild(make('span', { class: 'aurora-chars-tone-label', text: this.t('emojiTone') }));
    TONES.forEach(function (entry, i) {
      var btn = make('button', {
        type: 'button', 'aria-label': self.t('emojiTone') + ': ' + self.t(entry.key),
        title: self.t(entry.key), 'aria-pressed': i === toneIndex() ? 'true' : 'false'
      });
      btn.style.setProperty('--tone', entry.color);
      btn.addEventListener('click', function () {
        tone = entry.mod;
        self._charTone = tone;
        if (store) { try { store.setItem(TONE_KEY, tone); } catch (err) { /* storage can be disabled */ } }
        toneButtons.forEach(function (b, j) { b.setAttribute('aria-pressed', j === i ? 'true' : 'false'); });
        allEntries.forEach(function (en) { en.button.textContent = charFor(en.item); });
        search.focus();
      });
      toneRow.appendChild(btn);
      toneButtons.push(btn);
    });
    var activeCat = 'all';
    var catRow = make('div', { class: 'aurora-chars-cats', role: 'group', 'aria-label': this.t('emojiCategories') });
    var catButtons = [];
    [['all', 'emojiAll'], ['faces', 'emojiFaces'], ['hands', 'emojiHands'], ['nature', 'emojiNature'],
      ['food', 'emojiFood'], ['objects', 'emojiObjects'], ['symbols', 'emojiSymbols']].forEach(function (def) {
      var btn = make('button', {
        type: 'button', class: 'aurora-chars-cat', text: self.t(def[1]), 'data-cat': def[0],
        'aria-pressed': def[0] === 'all' ? 'true' : 'false'
      });
      btn.addEventListener('click', function () {
        activeCat = def[0];
        catButtons.forEach(function (b) { b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });
        if (search.value) search.value = '';
        filter();
        search.focus();
      });
      catRow.appendChild(btn);
      catButtons.push(btn);
    });
    head.appendChild(catRow);
    head.appendChild(toneRow);
    var metaRow = make('div', { class: 'aurora-chars-meta', hidden: true });
    var countEl = make('span', { class: 'aurora-chars-count', 'aria-live': 'polite', 'aria-atomic': 'true' });
    var undoClear = make('button', { type: 'button', class: 'aurora-chars-undo', hidden: true, text: self.t('undo') });
    undoClear.addEventListener('click', undoRecents);
    metaRow.appendChild(countEl);
    metaRow.appendChild(undoClear);
    head.appendChild(metaRow);
    var statusEl = make('span', { class: 'aurora-sr-only aurora-chars-status', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' });
    head.appendChild(statusEl);
    function announce(message) { statusEl.textContent = message; }
    function syncHead() {
      wrap.style.setProperty('--aurora-chars-head-h', Math.ceil(head.getBoundingClientRect().height) + 'px');
    }
    wrap._auroraOpened = syncHead;
    var groups = [];
    var recentGroup = null;
    var undoState = null;
    var removeMode = false;
    function syncUndo() { undoClear.hidden = !undoState; }
    function addGroup(list, labelText, isRecent) {
      var section = make('div', { class: 'aurora-chars-group' });
      var labelEl = make('div', { class: 'aurora-chars-label' + (isRecent ? ' aurora-chars-label-row' : ''), text: isRecent ? '' : labelText });
      if (isRecent) {
        labelEl.appendChild(make('span', { text: labelText }));
        var actions = make('span', { class: 'aurora-chars-actions' });
        var clearBtn = make('button', { type: 'button', class: 'aurora-chars-clear', text: self.t('emojiClear') });
        clearBtn.addEventListener('click', clearRecents);
        var removeBtn = make('button', {
          type: 'button', class: 'aurora-chars-remove', text: self.t('remove'),
          'aria-label': self.t('remove'), 'aria-pressed': 'false'
        });
        removeBtn.addEventListener('click', function () {
          removeMode = !removeMode;
          removeBtn.setAttribute('aria-pressed', removeMode ? 'true' : 'false');
          section.classList.toggle('aurora-chars-removing', removeMode);
        });
        actions.appendChild(clearBtn);
        actions.appendChild(removeBtn);
        labelEl.appendChild(actions);
      }
      section.appendChild(labelEl);
      var grid = make('div', { class: 'aurora-chars-grid', role: 'group', 'aria-label': labelText });
      var entries = [];
      list.forEach(function (item) {
        var button = make('button', {
          type: 'button', class: 'aurora-char' + (isRecent ? ' aurora-char-recent' : ''), text: charFor(item),
          'aria-label': item.name, title: item.name
        });
        button.tabIndex = -1;
        button.addEventListener('click', function () {
          if (isRecent && removeMode) { removeRecent(item.ch); return; }
          var ch = charFor(item);
          remember(ch);
          self._closePopover(); self._restoreRange(); self.insertText(ch);
        });
        if (isRecent) {
          button.addEventListener('contextmenu', function (event) {
            event.preventDefault();
            removeRecent(item.ch);
          });
        }
        grid.appendChild(button);
        var shortcode = item.shortcode || '';
        var hay = foldEmoji(item.ch + ' ' + item.name + ' ' + (item.keywords || '') + ' ' + shortcode + ' ' + shortcode.replace(/_/g, ' ') + ' ' + labelText);
        var entry = {
          button: button, item: item, isRecentEntry: !!isRecent, order: entries.length,
          hay: hay, foldName: foldEmoji(item.name)
        };
        entries.push(entry);
        allEntries.push(entry);
      });
      section.appendChild(grid);
      wrap.appendChild(section);
      var group = { section: section, grid: grid, entries: entries, base: entries.slice(), isRecent: !!isRecent, sorted: false };
      groups.push(group);
      return group;
    }
    function removeRecentEntries(ch) {
      if (!recentGroup) return;
      recentGroup.entries.slice().forEach(function (entry) {
        if (ch !== undefined && entry.item.ch !== ch) return;
        var ei = recentGroup.entries.indexOf(entry);
        if (ei >= 0) recentGroup.entries.splice(ei, 1);
        var ai = allEntries.indexOf(entry);
        if (ai >= 0) allEntries.splice(ai, 1);
        if (entry.button.parentNode) entry.button.parentNode.removeChild(entry.button);
      });
      if (recentGroup.entries.length) return;
      var gi = groups.indexOf(recentGroup);
      if (gi >= 0) groups.splice(gi, 1);
      if (recentGroup.section.parentNode) recentGroup.section.parentNode.removeChild(recentGroup.section);
      recentGroup = null;
      removeMode = false;
    }
    function writeRecents(chars) {
      var list = chars.slice(0, 8);
      memoryRecent = list.slice();
      self._charRecent = memoryRecent;
      if (!store) return;
      try {
        if (list.length) store.setItem(RECENT_KEY, JSON.stringify(list));
        else store.removeItem(RECENT_KEY);
      } catch (err) { /* storage can be disabled */ }
    }
    function clearRecents() {
      var list = recentChars();
      if (!list.length) return;
      undoState = { type: 'clear', list: list.slice() };
      syncUndo();
      removeMode = false;
      writeRecents([]);
      removeRecentEntries();
      filter();
      announce(self.t('emojiCleared'));
      search.focus();
    }
    function rebuildRecent(list) {
      if (recentGroup) {
        var oi = groups.indexOf(recentGroup);
        if (oi >= 0) groups.splice(oi, 1);
        if (recentGroup.section.parentNode) recentGroup.section.parentNode.removeChild(recentGroup.section);
        recentGroup = null;
      }
      if (!list.length) return;
      var group = addGroup(list, self.t('emojiRecent'), true);
      wrap.insertBefore(group.section, head.nextSibling);
      var gi = groups.indexOf(group);
      if (gi >= 0) groups.splice(gi, 1);
      groups.unshift(group);
      recentGroup = group;
    }
    function undoRecents() {
      if (!undoState) return;
      var state = undoState;
      undoState = null;
      syncUndo();
      writeRecents(state.list.slice());
      rebuildRecent(state.list.map(recentItem).filter(Boolean));
      filter();
      search.focus();
    }
    function removeRecent(ch) {
      var before = recentChars();
      var idx = before.indexOf(ch);
      if (idx < 0) return;
      var entry = recentGroup && recentGroup.entries.filter(function (e) { return e.item.ch === ch; })[0];
      var name = entry ? entry.item.name : ch;
      undoState = { type: 'remove', list: before.slice(), index: idx };
      syncUndo();
      writeRecents(before.filter(function (item) { return item !== ch; }));
      removeRecentEntries(ch);
      filter();
      announce(self.t('emojiRemoved', { name: name }));
      var remaining = recentGroup ? recentGroup.entries : [];
      if (remaining.length && !remaining[0].button.hidden) {
        var target = remaining[Math.min(idx, remaining.length - 1)];
        target.button.tabIndex = 0;
        target.button.focus();
      } else if (!remaining.length) {
        search.focus();
      }
    }
    function recentChars() {
      if (!store) return memoryRecent.slice(0, 8);
      try {
        var saved = JSON.parse(store.getItem(RECENT_KEY) || '[]');
        return Array.isArray(saved) ? saved.slice(0, 8) : [];
      } catch (err) { return []; }
    }
    function remember(ch) {
      var list = recentChars().filter(function (item) { return item !== ch; });
      list.unshift(ch);
      writeRecents(list);
      undoState = null;
      syncUndo();
      removeMode = false;
    }
    var recent = recentChars().map(recentItem).filter(Boolean);
    if (recent.length) recentGroup = addGroup(recent, this.t('emojiRecent'), true);
    addGroup(emojiItems, this.t('emoji'), false);
    addGroup(specialItems, this.t('specialChars'), false);
    var empty = make('p', { class: 'aurora-chars-empty', role: 'status', text: this.t('emojiNoResults') });
    empty.hidden = true;
    wrap.appendChild(empty);
    function updateTabs(group) {
      var first = null;
      group.entries.forEach(function (entry) {
        entry.button.tabIndex = -1;
        if (!first && !group.section.hidden && !entry.button.hidden) first = entry.button;
      });
      if (first) first.tabIndex = 0;
    }
    function scoreEntry(entry, q, tokens) {
      var hay = entry.hay;
      for (var i = 0; i < tokens.length; i++) if (hay.indexOf(tokens[i]) < 0) return -1;
      var name = entry.foldName;
      if (name === q) return 0;
      if (name.indexOf(q) === 0) return 1;
      var words = name.split(/[^a-z0-9]+/);
      var wordPrefix = tokens.every(function (t) {
        return words.some(function (w) { return w && w.indexOf(t) === 0; });
      });
      if (wordPrefix) return 2;
      var inName = true;
      for (var k = 0; k < tokens.length; k++) if (name.indexOf(tokens[k]) < 0) { inName = false; break; }
      if (inName) return 3;
      if (name.indexOf(tokens[0]) >= 0) return 4;
      return 5;
    }
    function setMeta() {
      var show = !!(countEl.textContent || !undoClear.hidden);
      if (metaRow.hidden === !show) return;
      metaRow.hidden = !show;
      syncHead();
    }
    function filter() {
      var q = foldEmojiQuery(search.value);
      var tokens = q ? q.split(/\s+/).filter(Boolean) : [];
      var searching = tokens.length > 0;
      var catOnly = !searching && activeCat !== 'all';
      var filtering = searching || catOnly;
      var shown = 0;
      groups.forEach(function (group) {
        var visible = 0;
        if (!group.isRecent && !searching && group.sorted) {
          group.entries.length = 0;
          group.base.forEach(function (entry) {
            group.entries.push(entry);
            if (entry.button.parentNode === group.grid) group.grid.appendChild(entry.button);
          });
          group.sorted = false;
        }
        var rows = group.entries.map(function (entry) {
          var score = 0;
          var match = false;
          if (group.isRecent) match = !filtering;
          else if (searching) { score = scoreEntry(entry, q, tokens); match = score >= 0; }
          else if (catOnly) match = entry.item.cat === activeCat;
          else match = true;
          return { entry: entry, score: score, orig: entry.order, match: match };
        });
        if (searching) {
          rows.sort(function (a, b) {
            if (a.match !== b.match) return a.match ? -1 : 1;
            return a.score - b.score || a.orig - b.orig;
          });
          group.entries.length = 0;
        }
        rows.forEach(function (row) {
          if (searching) {
            group.entries.push(row.entry);
            if (row.entry.button.parentNode === group.grid) group.grid.appendChild(row.entry.button);
          }
          row.entry.button.hidden = !row.match;
          if (row.match) visible++;
        });
        if (searching) group.sorted = true;
        group.section.hidden = group.isRecent ? (filtering || !group.entries.length) : !visible;
        if (!group.isRecent) shown += visible;
        updateTabs(group);
      });
      empty.hidden = shown > 0;
      countEl.textContent = filtering ? self.t(shown === 1 ? 'matchOne' : 'matches', { n: shown }) : '';
      setMeta();
    }
    function visibleGroups() {
      var list = [];
      groups.forEach(function (group) {
        if (group.section.hidden) return;
        var buttons = [];
        group.entries.forEach(function (entry) {
          if (!entry.button.hidden) buttons.push(entry.button);
        });
        if (!buttons.length) return;
        var cols = 8;
        try {
          var tracks = (window.getComputedStyle(group.grid).gridTemplateColumns || '').trim().split(/\s+/).filter(Boolean);
          if (tracks.length) cols = tracks.length;
        } catch (err) { /* default to the wide grid */ }
        list.push({ buttons: buttons, cols: cols });
      });
      return list;
    }
    function firstButton() {
      var list = visibleGroups();
      return list.length ? list[0].buttons[0] : null;
    }
    function setTabStop(list, button) {
      list.buttons.forEach(function (b) { b.tabIndex = b === button ? 0 : -1; });
    }
    search.addEventListener('input', function () {
      if (activeCat !== 'all' && search.value.trim()) {
        activeCat = 'all';
        catButtons.forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-cat') === 'all' ? 'true' : 'false'); });
      }
      filter();
    });
    wrap.addEventListener('keydown', function (event) {
      if (event.target === search) {
        if (event.key === 'Enter') {
          var pick = firstButton();
          if (pick) { event.preventDefault(); pick.click(); }
          return;
        }
        if (event.key === 'Escape' && search.value) {
          event.preventDefault();
          search.value = '';
          filter();
          return;
        }
        if (event.key === 'ArrowDown') {
          var first = firstButton();
          if (first) { event.preventDefault(); first.focus(); }
        } else if (event.key === 'ArrowUp') {
          var listsUp = visibleGroups();
          var lastGroup = listsUp.length ? listsUp[listsUp.length - 1] : null;
          if (lastGroup && lastGroup.buttons.length) {
            event.preventDefault();
            var lastBtn = lastGroup.buttons[lastGroup.buttons.length - 1];
            setTabStop(lastGroup, lastBtn);
            lastBtn.focus();
          }
        }
        return;
      }
      var button = event.target && event.target.closest ? event.target.closest('.aurora-char') : null;
      if (!button) return;
      if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && event.key !== ' ') {
        event.preventDefault();
        search.value += event.key;
        search.focus();
        filter();
        return;
      }
      if (event.key === 'Delete') {
        var deleting = null;
        allEntries.forEach(function (en) { if (!deleting && en.button === button && en.isRecentEntry) deleting = en; });
        if (deleting) {
          event.preventDefault();
          removeRecent(deleting.item.ch);
          return;
        }
      }
      var lists = visibleGroups();
      var gi = -1, index = -1;
      for (var g = 0; g < lists.length; g++) {
        var at = lists[g].buttons.indexOf(button);
        if (at >= 0) { gi = g; index = at; break; }
      }
      if (gi < 0) return;
      var current = lists[gi];
      var buttons = current.buttons;
      var cols = current.cols;
      var targetGroup = current;
      var next = index;
      if (event.key === 'ArrowRight') next = (index + 1) % buttons.length;
      else if (event.key === 'ArrowLeft') next = (index - 1 + buttons.length) % buttons.length;
      else if (event.key === 'ArrowDown') {
        if (index + cols < buttons.length) next = index + cols;
        else if (lists[gi + 1]) {
          targetGroup = lists[gi + 1];
          next = Math.min(index % cols, targetGroup.buttons.length - 1);
        } else next = -1;
      } else if (event.key === 'ArrowUp') {
        if (index - cols >= 0) next = index - cols;
        else if (lists[gi - 1]) {
          var above = lists[gi - 1];
          targetGroup = above;
          var rowStart = Math.floor((above.buttons.length - 1) / above.cols) * above.cols;
          next = Math.min(rowStart + (index % cols), above.buttons.length - 1);
        } else {
          event.preventDefault();
          search.focus();
          return;
        }
      } else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = buttons.length - 1;
      else return;
      event.preventDefault();
      if (next < 0) return;
      var target = targetGroup.buttons[next];
      if (target === button) return;
      if (targetGroup !== current) setTabStop(current, buttons[0]);
      setTabStop(targetGroup, target);
      target.focus();
    });
    filter();
    return wrap;
  };

  /** Inserts plain text at the caret (as a text node, never as HTML). */
  P.insertText = function (text) {
    this._pushHistory();
    var r = this._currentRange() || this._restoreRange();
    if (!r) { this.editable.appendChild(document.createTextNode(text)); this.afterEdit(); return; }
    r.deleteContents();
    var node = document.createTextNode(text);
    r.insertNode(node);
    var after = document.createRange();
    after.setStartAfter(node); after.collapse(true);
    var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(after);
    this.afterEdit();
  };

  function enclosing(node, name, stop) {
    var n = node.parentNode;
    while (n && n !== stop) { if (n.nodeName === name) return n; n = n.parentNode; }
    return null;
  }

  /** Selects the contents of a node (keeps the editor's selection on the block we just made). */
  function selectNode(node) {
    var r = document.createRange();
    r.selectNodeContents(node);
    var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
  }

  /** Puts the caret at the start of an element. */
  P._placeCaret = function (el) {
    var r = document.createRange();
    r.selectNodeContents(el); r.collapse(true);
    var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
  };

  AuroraDocs.escapeText = escapeText;
  AuroraDocs.loadChunk = loadChunk;
  AuroraDocs.triggerQuery = triggerQuery;
  AuroraDocs.EXTRA_FEATURES = EXTRA_FEATURES;
})(window.AuroraDocs);
