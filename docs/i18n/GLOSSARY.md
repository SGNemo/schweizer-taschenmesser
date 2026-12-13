# Glossary – UI terms

Active: Deutsch, English. Español, Français, Português columns: frozen ([FROZEN.md](FROZEN.md)), kept, not extended.

German is the source (`web/src/strings.ts`). Use these terms everywhere in the catalogs (`web/src/i18n/locales/<lang>/`) so the same thing always has the same name. Missing a term? Add it here in the same PR as the text.

One word names one thing ([design/qa8-words](../design/qa8-words/README.md), 2026-12-10): a row "old → new" is a rename that is decided; the UI follows with the packages there.

## Tone
| Language | Address | Style |
|---|---|---|
| Deutsch | du | friendly, short, calm; no guilt, no pressure (see `docs/design/FOCUS-WORDING.md`) |
| English | you (informal) | plain, short sentences; British spelling for words like "colour", "favourite" |
| Español | tú | neutral Spanish (no regionalisms) |
| Français | vous | polite but warm; "vous" is the usual app register in French |
| Português (Brasil) | você | Brazilian Portuguese, informal |

## Never translate
Nemo, Ko-fi, brand and product names (Google, Gmail, Outlook, Nextcloud, Claude, OpenAI, Gemini, Groq, OpenRouter, Mistral, Ollama, Tailscale, WebView2, Brave, Chrome, Edge, Windows, Android, GitHub, Hugging Face), technical tokens (PWA, APK, API, MCP, ICS, JSON, CSV, QR, TOTP, UUID, Base64, URL, HTTPS, Token, VAPID, Argon2id, AES-256), file names, codes, placeholders (`${…}`), keyboard keys inside shortcuts and the typed confirmation word `LÖSCHEN` (the app checks exactly this word). Keyboard modifier: German "Strg" is "Ctrl" in the other languages.

Examples of what a person types into **Schnell erfassen**, the **AI bar** ("Eintragen per KI") or the **calculator** stay in German: those parsers only understand German for now. Translate the explanation around them.

## Areas and modules
| Deutsch | English | Español | Français | Português (Brasil) |
|---|---|---|---|---|
| Übersicht | Overview | Resumen | Vue d'ensemble | Visão geral |
| Cockpit (Übersicht allein, Vollbild) | Cockpit | Cabina | Cockpit | Cockpit |
| Modulfarben (Einstellung) | Module colours | Colores de módulo | Couleurs des modules | Cores dos módulos |
| Planen | Plan | Planificar | Planifier | Planejar |
| Ruhe → Pause (Erinnerungen pausieren; früher Stumm/Zock-Modus) | Pause | Calma | Calme | Calma |
| Genommen (Antwort bei Einnahme) | Taken | Tomado | Pris | Tomado |
| Geld | Money | Dinero | Argent | Dinheiro |
| Haushalt | Household | Hogar | Maison | Casa |
| Wissen | Knowledge | Conocimiento | Savoir | Conhecimento |
| Tresor (area: Unterlagen + Passwörter; the password store itself is Passwort-Tresor) | Vault (area name only; the store is always the password vault, see English wording) | Bóveda | Coffre-fort | Cofre |
| System | System | Sistema | Système | Sistema |
| Kalender | Calendar | Calendario | Calendrier | Calendário |
| ToDos | To-dos | Tareas | Tâches | Tarefas |
| Planer | Planner | Planificador | Planificateur | Planejador |
| Verfügbar (Zeit je Tag) | Available | Disponible | Disponible | Disponível |
| Blocker | Blocker | Bloqueo | Blocage | Bloqueio |
| Puffer | Buffer | Margen | Marge | Folga |
| festnageln | pin | fijar | fixer | fixar |
| Frist | Deadline | Fecha límite | Échéance | Prazo |
| Finanzen | Finances | Finanzas | Finances | Finanças |
| Rechnungen | Invoices | Facturas | Factures | Faturas |
| Abos | Subscriptions | Suscripciones | Abonnements | Assinaturas |
| Budgets & Sparziele → Budgets (module) | Budgets | – | – | – |
| Notizen | Notes | Notas | Notes | Notas |
| Zettel → Schmierzettel (pinned note; never Notizzettel) | Scratchpad | Bloc rápido | Bloc-notes | Rascunho |
| Merkliste | Saved | Guardados | Enregistrés | Salvos |
| Merkzettel (one saved item) | Saved item | Elemento guardado | Élément enregistré | Item salvo |
| Lesezeichen | Bookmarks | Marcadores | Signets | Marcadores |
| Browser (Modul) | Browser | Navegador | Navigateur | Navegador |
| Listen | Lists | Listas | Listes | Listas |
| Einkauf / Packliste / Checkliste | Shopping / Packing list / Checklist | Compra / Lista de equipaje / Lista de control | Courses / Liste de bagages / Liste de contrôle | Compras / Lista de bagagem / Checklist |
| Vorräte | Pantry | Despensa | Provisions | Despensa |
| Personen | People | Personas | Personnes | Pessoas |
| Unterlagen (module, items, onboarding set; also Papiere, never "papers") | Documents | Documentos | Documents | Documentos |
| Accounts → Passwörter (password vault; module id stays `accounts`) | Passwords | Contraseñas | Mots de passe | Senhas |
| Dieser PC | This PC | Este PC | Ce PC | Este PC |
| Chat → KI-Chat | AI chat | Chat | Chat | Chat |
| Werkzeuge | Tools | Herramientas | Outils | Ferramentas |

## App terms
| Deutsch | English | Español | Français | Português (Brasil) |
|---|---|---|---|---|
| Modul-Bibliothek | Module library | Biblioteca de módulos | Bibliothèque de modules | Biblioteca de módulos |
| Widget → Karte | Card | Tarjeta | Carte | Cartão |
| Karte hinzufügen (pin a widget) | Add card | Añadir tarjeta | Ajouter une carte | Adicionar cartão |
| Favoriten | Favourites | Favoritos | Favoris | Favoritos |
| Einstellungen | Settings | Ajustes | Paramètres | Configurações |
| Einrichtung / Einrichtungsassistent | Setup / setup assistant | Configuración inicial / asistente | Configuration / assistant de configuration | Configuração / assistente de configuração |
| Startdaten → Importieren | Import | Importar | Importer | Importar |
| Befehlspalette → Suchen | Search | Buscar | Rechercher | Buscar |
| Erweitert (switch) → Mehr Felder anzeigen | Show more fields | Mostrar más campos | Afficher plus de champs | Mostrar mais campos |
| Satz eintragen (Mit KI eintragen, no provider) | Add a sentence | Añadir una frase | Saisir une phrase | Adicionar uma frase |
| Schnell erfassen / Schnellerfassung | Quick capture | Captura rápida | Saisie rapide | Captura rápida |
| Jetzt wichtig | Important now | Importante ahora | Important maintenant | Importante agora |
| Jetzt dran | Up next | Ahora toca | À faire maintenant | Agora |
| Als Nächstes | Next | Lo siguiente | Ensuite | A seguir |
| Fokusmodus | Focus mode | Modo concentración | Mode concentration | Modo foco |
| Eingang (to-do inbox) | Inbox | Bandeja de entrada | Boîte de réception | Caixa de entrada |
| Irgendwann | Someday | Algún día | Un jour | Algum dia |
| Erinnerung (what Nemo tells you; entry and bell item) | Reminder | Recordatorio | Rappel | Lembrete |
| Termin (never "appointment"; Arzttermin etc. stay an event) | Event | Evento | Événement | Evento |
| Benachrichtigung (how the device shows it; settings page, push) | Notification | Notificación | Notification | Notificação |
| Ruhezeit | Quiet hours | Horas de silencio | Heures calmes | Horário de silêncio |
| Sync / Synchronisation | Sync | Sincronización | Synchronisation | Sincronização |
| Sync-Server | Sync server | Servidor de sincronización | Serveur de synchronisation | Servidor de sincronização |
| Ende-zu-Ende-Verschlüsselung | End-to-end encryption | Cifrado de extremo a extremo | Chiffrement de bout en bout | Criptografia de ponta a ponta |
| Passphrase → Passwortsatz (mehrere Wörter) | Passphrase (several words) | Frase de contraseña (varias palabras) | Phrase secrète (plusieurs mots) | Frase secreta (várias palavras) |
| Backup | Backup | Copia de seguridad | Sauvegarde | Backup |
| Wiederherstellen | Restore | Restaurar | Restaurer | Restaurar |
| KI / KI-Assistent | AI / AI assistant | IA / asistente de IA | IA / assistant IA | IA / assistente de IA |
| Anbieter (AI) | Provider | Proveedor | Fournisseur | Provedor |
| Eintragen per KI | Add with AI | Añadir con IA | Ajouter avec l'IA | Adicionar com IA |
| Lokales Modell | Local model | Modelo local | Modèle local | Modelo local |
| Lokale Schnittstelle (never KI-Zugriff, Lokale API) | Local interface | Interfaz local | Interface locale | Interface local |
| Zugang (API access) | Access | Acceso | Accès | Acesso |
| Verbindungen / Connector | Connections | Conexiones | Connexions | Conexões |
| Supporter / Unterstützer | Supporter | Colaborador | Soutien | Apoiador |
| Supporter-Code | Supporter code | Código de colaborador | Code de soutien | Código de apoiador |
| Dev-Preview | Dev preview | Dev preview | Dev preview | Dev preview |
| Lesehilfe | Reading aid | Ayuda de lectura | Aide à la lecture | Ajuda de leitura |
| Darstellung | Appearance | Apariencia | Apparence | Aparência |
| Farbschema (hell/dunkel; never Thema) / Akzent | Colour scheme / accent | Esquema de color / acento | Thème de couleurs / accent | Esquema de cores / destaque |
| Rückgängig | Undo | Deshacer | Annuler | Desfazer |
| <Ding> eintragen (a page's main action: head, plus, dialog, empty state, save) | Add <thing> | – | – | – |
| Hinzufügen (joins something existing: part, attachment, calendar, zone) | Add | Añadir | Ajouter | Adicionar |
| Neue Liste / Neue Seite (things one creates to write in) | New list / New page | – | – | – |
| Löschen | Delete | Eliminar | Supprimer | Excluir |
| Fällig / überfällig | Due / overdue | Vence / vencido | À échéance / en retard | Vence / atrasado |
| Abbuchung | Charge | Cargo | Prélèvement | Cobrança |
| Kündigungsfrist | Notice period | Plazo de cancelación | Délai de résiliation | Prazo de cancelamento |
| Buchung | Transaction | Movimiento | Opération | Lançamento |
| Konto (finance) | Account | Cuenta | Compte | Conta |
| Kategorie | Category | Categoría | Catégorie | Categoria |
| Sparziel | Savings goal | Meta de ahorro | Objectif d'épargne | Meta de economia |
| Geschenkidee | Gift idea | Idea de regalo | Idée cadeau | Ideia de presente |
| Laufwerk | Drive | Unidad | Lecteur | Unidade |
| Papierkorb | Recycle bin | Papelera | Corbeille | Lixeira |
| Ruhig (the settings profile; nothing else) | Calm | – | – | – |
| Profil (settings profile only) | Profile | – | – | – |
| Startpaket (module choice in the setup, früher Profil) | Starter set | – | – | – |
| Rolle (chat: name, model, instructions; früher Profil) | Role | – | – | – |
| Voreinstellung (Dieser PC, früher Profil) | Preset | – | – | – |
| Kurz / Ausführlich (views of the overview; früher Ruhig) | Brief / Detailed | – | – | – |
| Wenig Farbe (colour mode; früher Ruhig) | Less colour | – | – | – |
| Mehr alone (bottom bar only); elsewhere Mehr/Weitere + noun; bare Weitere for overflow tabs and chips | More; More <noun>; Other | – | – | – |
| Glocke (in sentences; panel title Erinnerungen) | the bell (Reminders) | – | – | – |
| Erinnern / Vorab erinnern / Erneut erinnern | Remind me / Remind ahead / Remind again | – | – | – |
| Ohne KI (answers from rules; never "nur lokal") | Without AI | – | – | – |
| Auf diesem Rechner (Ollama; never "lokal") | On this computer | – | – | – |
| Abstände (früher Dichte) | Spacing | – | – | – |
| Farbpalette (Supporter; früher Farbthema) | Colour palette | – | – | – |
| Master-Passwort (Passwort-Tresor) | Master password | – | – | – |
| Limit (one monthly cap in Budgets) | Limit | – | – | – |

## English wording (one word per thing)

Decided 2026-12-13 (`fix/en-wording-glossary`); the English catalog follows. Check a new text against this list before it ships.

| German | Say | Do not say |
|---|---|---|
| Termin | event | appointment (only a typed example the parser matches, e.g. "book an appointment") |
| Tresor (area) | Vault: the area name in the navigation and the keyboard help, nothing else | "vault" for Documents |
| Passwort-Tresor, Tresor in Passwörter | password vault; inside the Passwords screens "the vault" is clear | a bare "vault" in settings, import, shortcuts or tools (it could mean the area) |
| Unterlagen, Papiere | documents | papers, important papers |
| Bedenkzeit (cooling-off list, Merkzettel) | cooling-off, cooling-off list, cooling-off period | thinking time, thinking list |
| Eintrag, N Einträge (a counted list entry) | entry, entries | item(s), unless the thing is named "item" here (Merkzettel = saved item, Vorrat = pantry item, list items) |
| Noch ohne Tag | no day yet, with no day | without a day |
| N von M Wochen geschafft | weeks achieved | weeks met |
| Vorrat (Anzahl) | quantity in stock | stock (count) |
| Der Rest geht weiter | the rest follows | the rest goes on |

Unused texts: `npm run check:i18n` lists German texts whose key name no code reads (warning only). Delete them in German and English. A text picked by a computed key (`t.x[`${name}Hint`]`) goes into `web/src/i18n/unused-allow.json`.
