# LEDVANCE / SYLVANIA

Pilotez vos lampes, rubans LED, prises et interrupteurs **LEDVANCE / SYLVANIA SMART+ WiFi** depuis Gladys : marche/arrêt, luminosité, température de blanc, couleur, mesure de consommation des prises.

La gamme SMART+ WiFi fonctionne avec le cloud Tuya : l'intégration s'y connecte par l'API officielle Tuya Cloud, avec les identifiants d'un projet cloud gratuit lié au compte de votre application. Une connexion Internet est nécessaire.

> **Modèles Matter** : les lampes Matter récentes de LEDVANCE fonctionnent en local, sans cloud. Ajoutez-les plutôt avec l'intégration **Matter** intégrée à Gladys.
>
> **Les modèles SMART+ Bluetooth et Zigbee** ne sont pas gérés par cette intégration (utilisez l'intégration Zigbee2mqtt pour les modèles Zigbee).

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **LEDVANCE / SYLVANIA** et cliquez sur **Installer**.
3. Attendez le démarrage du conteneur : l'intégration apparaît dans la liste.

## Configuration

### 1. Créer un projet cloud

1. Créez un compte gratuit sur la [plateforme Tuya IoT](https://platform.tuya.com/) (n'importe quelle adresse e-mail).
2. **Cloud** → **Development** → **Create Cloud Project** : choisissez la méthode de développement **Smart Home** et le **centre de données** de votre région (Central Europe pour la plupart des utilisateurs européens). Gardez les services d'API proposés (IoT Core, Authorization).
3. Dans l'onglet **Overview** du projet, notez l'**Access ID/Client ID** et l'**Access Secret/Client Secret**.

### 2. Lier le compte de votre application

Dans l'onglet **Devices** du projet : **Link App Account** → **Add App Account**, puis scannez le QR code avec l'application qui contient vos lampes (onglet **Moi**, icône de scan en haut). Les appareils apparaissent dans le projet.

Si l'application LEDVANCE ou SYLVANIA ne propose pas de scanner le code, installez l'application **Smart Life**, ajoutez-y vos appareils SMART+ WiFi (ils sont compatibles), puis liez ce compte.

### 3. Remplir l'intégration

Dans l'onglet **Configuration** de l'intégration dans Gladys :

- **Access ID** et **Access Secret** : les valeurs du projet ;
- **Centre de données** : celui du projet ;
- **Intervalle de rafraîchissement** : fréquence de lecture des états (120 s par défaut). Chaque lecture est un appel au cloud : l'offre gratuite du projet cloud a un quota mensuel, restez raisonnable.

Enregistrez, puis cliquez sur **Tester la connexion** : l'intégration indique combien de lampes et de prises elle a trouvées. L'état en haut de la page explique un éventuel problème (identifiants refusés, service IoT Core expiré...). Le service gratuit IoT Core doit être renouvelé sur la plateforme tous les quelques mois.

## Utilisation

Ouvrez **Découverte** dans l'intégration pour ajouter les appareils à Gladys. Chacun reçoit les fonctions qu'il possède vraiment :

| Appareil                 | Fonctions                                                                      |
| ------------------------ | ------------------------------------------------------------------------------ |
| Ampoule, ruban, spot...  | Marche/arrêt, luminosité, température de blanc, couleur (RVB)                  |
| Prise, multiprise, inter | Marche/arrêt par sortie, puissance (W), tension (V) et courant (mA) si mesurés |

Les états sont relus à l'intervalle choisi, et juste après chaque commande envoyée depuis Gladys. Un appareil débranché ou sans Wi-Fi affiche un badge rouge « injoignable ».

## Scènes et tableaux de bord

**Déclencheurs**

- **Appareil LEDVANCE en ligne ou hors ligne** : une lampe ou une prise a perdu sa connexion au cloud, ou l'a retrouvée (coupure de courant, Wi-Fi en panne). Filtrez par appareil et par nouvel état ; la scène reçoit `device_name` et `status`.
- **Nouvel appareil LEDVANCE trouvé** : un appareil a été ajouté au compte de l'application lié. Filtrez par type (lampe, prise) ; la scène reçoit `device_name`, `device_type` et `online`.

**Actions**

- **Rafraîchir les appareils LEDVANCE** : relit tout de suite chaque état. Sorties : appareils en ligne, appareils hors ligne, lampes allumées.
- **Éteindre toutes les lampes LEDVANCE** : les lampes seulement, ou les lampes et les prises. Sortie : le nombre d'appareils éteints.
- **Faire clignoter une lampe LEDVANCE** : fait clignoter une lampe 1 à 5 fois comme alerte visuelle, puis rétablit son état. Sortie : le nombre de clignotements.

**Widget de tableau de bord**

Le widget **Lampes LEDVANCE** montre combien de lampes sont allumées, combien d'appareils sont en ligne, l'état de chaque appareil (allumé avec sa luminosité ou sa puissance, éteint, hors ligne), et deux boutons : **Tout éteindre** et **Actualiser**.

## Aide

Une question ou un problème ? Demandez sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/prohand/gladys-ledvance-sylvania/issues).
