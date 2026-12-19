# howlongto100

Combien de temps me reste-t-il pour faire le **100 % des succès** de chacun de mes jeux Steam ?

Un script Python récupère ta bibliothèque Steam, tes succès et des temps de complétion communautaires, puis génère une **page HTML autonome** : un tableau triable par temps restant, filtrable, lisible sur mobile, qui s'ouvre directement dans le navigateur (aucun serveur, aucune dépendance externe).

Testé sur une bibliothèque de ~1 800 jeux.

## Sources de données

| Source | Utilisée pour | Remarques |
|---|---|---|
| [API Web Steam](https://steamcommunity.com/dev) | jeux possédés, temps joué, succès débloqués | clé API requise |
| [SteamHunters](https://steamhunters.com) | temps médian de complétion à 100 %, succès non obtenables, DLC, tags | source préférée, API publique non documentée |
| [SteamHunters](https://steamhunters.com) | note SteamDB (avis des joueurs Steam) | même requête que ci-dessus, aucune requête en plus |
| Magasin Steam (`appdetails`) | note Metacritic (presse) | une requête par jeu, sans clé ; absente quand la fiche Steam n'en affiche pas |
| [HowLongToBeat](https://howlongtobeat.com) | durée « Completionist » | secours uniquement, via [`howlongtobeatpy`](https://pypi.org/project/howlongtobeatpy/) ; temps déclarés, **pas** basés sur les succès Steam ; appariement par nom |

Ces APIs ne renvoient pas d'en-tête CORS : elles ne sont pas lisibles depuis une page web, d'où le script.

## Installation

Python 3 (testé avec 3.14).

```bash
git clone https://github.com/ManuelCombe/howlongto100.git
cd howlongto100
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
cp .env.example .env
```

Puis remplis `.env` :

- `STEAM_API_KEY` : ta clé, à créer sur <https://steamcommunity.com/dev/apikey> ;
- `STEAM_ID` : ton SteamID64 (17 chiffres, par ex. via <https://steamid.io>).

Ton profil Steam doit être public, au moins la section **Détails des jeux**.

## Utilisation

```bash
.venv/bin/python src/main.py sync      # récupère les données et remplit le cache
.venv/bin/python src/main.py report    # génère output/rapport.html depuis le cache
.venv/bin/python src/main.py all       # sync puis report
```

Option `--limite N` : ne traiter que les N jeux les plus joués (pratique pour un premier essai).

### Publier en ligne (optionnel)

```bash
.venv/bin/python src/main.py deploy    # publie output/rapport.html sur Cloudflare Workers
```

Copie le rapport en `output/site/index.html` et lance `npx wrangler deploy` (Node.js requis, `npx wrangler login` la première fois). Le nom du Worker et le domaine sont dans `wrangler.jsonc` : adapte-les à ton compte. L'adresse `*.workers.dev` est désactivée ; protège le domaine avec Cloudflare Access si tu ne veux pas que ta bibliothèque soit publique.

Le dossier `pages/` (facultatif, non versionné) est publié à côté du rapport. S'il contient `pages/quoi-jouer/index.html`, le rapport affiche une navigation vers `/quoi-jouer/`. Cette page lit `/api/steam`, que le Worker (`worker/index.js`) relaie vers `sc.camcc.fyi/api/steam` : adapte cette adresse à ton cas. Un déploiement remplace tout le site, donc `pages/` doit être présent sur la machine qui déploie.

- La première synchronisation est lente : une requête Steam par jeu pour les succès (~20 min pour 1 500 jeux), puis une pour la note Metacritic (~1 h pour 1 500 jeux, délai prudent pour ne pas être limité par le magasin Steam). Les suivantes ne redemandent que ce qui a changé (temps de jeu modifié) ou expiré.
- Ctrl+C à tout moment : tout est enregistré au fil de l'eau dans `cache/cache.sqlite`, la relance reprend où elle s'était arrêtée.
- Une erreur sur un jeu n'arrête jamais le traitement : elle est listée en fin de sync et le jeu sera réessayé la fois suivante.

## Tags perso : « jamais »

Chaque ligne du rapport a un bouton **jamais** pour écarter un jeu que tu ne joueras pas, sans le désinstaller. Les jeux « jamais » sont masqués par défaut (filtre « Afficher les « jamais » ») et retirés des totaux en tête. Un compteur indique : « X jeux jamais touchés, dont Y écartés, reste Z » (jamais touché = 0 minute de jeu).

La page est statique, elle ne peut pas écrire sur le disque :

1. les tags posés dans la page sont gardés dans le **localStorage** du navigateur ;
2. **Exporter les tags** télécharge un `tags.json` : place-le à la racine du projet (il est versionné) ;
3. au `report` suivant, le script relit `tags.json` et l'intègre à la page.

À l'ouverture, si un tag diffère entre le navigateur et `tags.json`, **la modification la plus récente l'emporte**, et un message liste ce qui a été conservé ou remplacé. **Importer les tags** recharge un `tags.json` dans la page, avec la même règle.

Format de `tags.json` (un tag retiré reste présent avec `"actif": false`, sa date sert à la fusion) :

```json
{
  "version": 1,
  "jeux": {
    "240": {
      "nom": "Counter-Strike: Source",
      "tags": { "jamais": { "actif": true, "modifie_le": "2026-11-09T08:00:00.000Z" } }
    }
  }
}
```

Pour ajouter un tag plus tard (« deck », « court »…), une entrée dans `TAGS` (`src/tags.py`) suffit pour avoir le bouton et le filtre.

## Calcul du temps restant

```
E               = temps estimé pour le 100 % (médiane SteamHunters, sinon HLTB Completionist)
par_temps       = max(0, E − temps joué)
par_proportion  = E × succès restants / succès total
temps restant   = max(par_temps, par_proportion)
```

Le maximum des deux est l'option prudente : il évite qu'un jeu « idlé » (cartes à échanger) sans aucun succès paraisse presque fini. La source et le détail du calcul sont affichés pour chaque jeu (survol de la colonne Source).

## Cas particuliers

| Cas | Traitement |
|---|---|
| Jeu sans succès | listé à part, hors tableau principal |
| Jeu à 100 % | « terminé », masqué par défaut |
| Pas d'estimation disponible | « inconnu », jamais compté comme 0 h |
| Succès non obtenables | badge rouge, exclu du total |
| Multijoueur / sans fin (tags MOBA, Competitive, MMO…) | badge rouge, exclu du total |
| Estimation > 1 000 h | badge rouge, exclu du total |
| Jeu marqué privé sur Steam | « inconnu », badge « privé » |
| Grande stratégie / 4X, DLC payant, peu de données, > 300 h | badge orange, reste dans le total |

Les seuils et listes de tags sont en tête de `src/compute.py`.

## Limites connues

- Toutes les estimations sont **communautaires** : à prendre comme un ordre de grandeur.
- L'API SteamHunters n'est pas documentée. Les temps sont supposés en minutes (cohérent sur tous les jeux testés) et correspondent probablement au temps de jeu total des joueurs ayant fini, donc plutôt hauts. Aucune limite de débit publiée : le script fait des lots de 100 jeux, une requête par seconde.
- HLTB n'a pas d'API officielle ; `howlongtobeatpy` peut casser si le site change.

## Structure

```
src/
  main.py               point d'entrée (sync / report / all)
  steam_api.py          appels à l'API Steam
  completion_sources.py SteamHunters et HLTB (une fonction par source)
  cache.py              cache SQLite
  compute.py            calcul du temps restant et avertissements
  report.py             génération de la page HTML
  tags.py               lecture de tags.json (tags perso) et liste des tags connus
  reseau.py             requêtes HTTP : délais, réessais, masquage de la clé
worker/
  index.js              Worker : fichiers statiques et relais /api/steam
```

## Confidentialité

La clé API et le SteamID ne sont lus que depuis `.env` ou les variables d'environnement, jamais écrits dans le code ni dans les logs. `.env`, le cache et le rapport généré sont exclus du dépôt.

## Licence

[MIT](LICENSE)
