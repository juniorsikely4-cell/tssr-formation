"""Référentiel des domaines du dictionnaire et des rubriques de veille."""

DOMAINES = {
    "reseaux": "Réseaux",
    "windows": "Windows (poste client)",
    "windows-server": "Windows Server",
    "active-directory": "Active Directory",
    "linux": "Linux",
    "virtualisation": "Virtualisation",
    "cloud": "Cloud",
    "cybersecurite": "Cybersécurité",
    "stockage": "Stockage",
    "sauvegarde": "Sauvegarde",
    "support": "Support informatique",
    "glpi": "GLPI",
    "bdd": "Bases de données",
    "materiel": "Matériel",
    "dev": "Développement",
    "automatisation": "Automatisation",
    "devops": "DevOps",
}

# Les 5 rubriques demandées pour la veille
VEILLE_DOMAINES = {
    "systemes": "Systèmes",
    "reseaux": "Réseaux",
    "cybersecurite": "Cybersécurité",
    "cloud": "Cloud",
    "support": "Support informatique",
}

SYSTEMES_CMD = {
    "windows": "Windows (invite de commandes)",
    "powershell": "Windows PowerShell",
    "linux": "Linux (shell Bash)",
    "cisco": "Équipement Cisco IOS",
    "sql": "Client SQL (MySQL/MariaDB)",
    "git": "Git (tout système)",
    "docker": "Docker (Linux ou Windows)",
    "multi": "Windows, Linux ou macOS",
    "glpi": "Serveur GLPI (Linux)",
    "esxi": "Hôte VMware ESXi (SSH)",
    "pfsense": "pfSense (shell)",
}

# Référentiel du titre professionnel TSSR (REAC TP-01351, version 2023) : 2 activités types, 9 CP
REFERENTIEL = {
    "blocs": {
        "1": "Exploiter les éléments de l'infrastructure et assurer le support aux utilisateurs",
        "2": "Maintenir l'infrastructure et contribuer à son évolution et à sa sécurisation",
    },
    "cp": {
        "1": {"bloc": "1", "titre": "Assurer le support utilisateur en centre de services"},
        "2": {"bloc": "1", "titre": "Exploiter des serveurs Windows et un domaine Active Directory"},
        "3": {"bloc": "1", "titre": "Exploiter des serveurs Linux"},
        "4": {"bloc": "1", "titre": "Exploiter un réseau IP"},
        "5": {"bloc": "2", "titre": "Maintenir des serveurs dans une infrastructure virtualisée"},
        "6": {"bloc": "2", "titre": "Automatiser des tâches à l'aide de scripts"},
        "7": {"bloc": "2", "titre": "Maintenir et sécuriser les accès à Internet et les interconnexions des réseaux"},
        "8": {"bloc": "2", "titre": "Mettre en place, assurer et tester les sauvegardes et les restaurations"},
        "9": {"bloc": "2", "titre": "Exploiter et maintenir les services de déploiement des postes de travail"},
    },
}
