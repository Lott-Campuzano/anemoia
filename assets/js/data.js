/* ==========================================================================
   ANEMOIA — Respaldo local sin conexión y catálogo de formas literarias
   --------------------------------------------------------------------------
   Contiene los mismos 4 textos demo iniciales (is_demo: true) sembrados en
   Supabase para garantizar lectura continua si no hay conexión a red.
   ========================================================================== */
(function (global) {
  "use strict";

  const FORMS = [
    { value: "poesia", label: "Poesía" },
    { value: "prosa-poetica", label: "Prosa poética" },
    { value: "ensayo", label: "Ensayo breve" },
    { value: "microcuento", label: "Microcuento" },
    { value: "cronica", label: "Crónica" },
    { value: "epistola", label: "Epístola" }
  ];

  const AUTHORS = [
    {
      id: "a1fb0ca7-f68f-46a6-bb39-ad97e1124d27",
      slug: "lott-campuzano",
      name: "Lott Campuzano",
      alias: "Lott",
      bio: "Editor y creador de Anemoia. Escribe apuntes sobre memoria, música y cuadernos de medianoche.",
      location: "México",
      website: "https://lott-campuzano.vercel.app/",
      instagram: "lotto_hc",
      is_founder: true,
      is_demo: false,
      is_active: true
    },
    {
      id: "58c71226-143b-47a6-9b4a-9dac1944f33d",
      slug: "demo-clara-mendizabal",
      name: "Clara Mendizábal",
      alias: "Autora demo",
      bio: "Perfil de muestra para ilustrar la lectura en Anemoia. Se retira automáticamente al publicar textos reales.",
      location: "Ciudad de México",
      website: "",
      instagram: "",
      is_founder: false,
      is_demo: true,
      is_active: true
    },
    {
      id: "610eb26e-4317-408c-9376-6aa29c5f75b4",
      slug: "demo-ines-valverde",
      name: "Inés Valverde",
      alias: "Autora demo",
      bio: "Perfil de muestra para ensayo literario y correspondencia. Se retira automáticamente al publicar textos reales.",
      location: "Oaxaca",
      website: "",
      instagram: "",
      is_founder: false,
      is_demo: true,
      is_active: true
    },
    {
      id: "e86b2fe5-933e-4431-8eeb-0bb27c2b000b",
      slug: "demo-tomas-ibarra",
      name: "Tomás Ibarra",
      alias: "Autor demo",
      bio: "Perfil de muestra para prosa breve y cuaderno de notas. Se retira automáticamente al publicar textos reales.",
      location: "Guadalajara",
      website: "",
      instagram: "",
      is_founder: false,
      is_demo: true,
      is_active: true
    }
  ];

  const PIECES = [
    {
      id: "0dd2fc9e-95a4-456d-b007-2917d5834cbe",
      slug: "demo-cartografia-de-un-cuarto-sin-reloj",
      author_id: "a1fb0ca7-f68f-46a6-bb39-ad97e1124d27",
      author_name: "Lott Campuzano",
      title: "Cartografía de un cuarto sin reloj",
      form: "poesia",
      year: "2026",
      epigraph: "Para quienes guardan sobres que nadie envió.",
      body:
        "Sobre la mesa duerme una taza fría\n" +
        "con la marca exacta de otra madrugada.\n" +
        "No recuerdo el año en que aprendimos\n" +
        "a nombrar la lluvia por el golpe en la lámina.\n\n" +
        "Alguien dejó un boleto de tren\n" +
        "dentro de un libro que no terminé.\n" +
        "Tiene fecha de un invierno anterior a mi nacimiento\n" +
        "y aun así reconozco el peso de la estación.\n\n" +
        "Tal vez recordar sea también eso:\n" +
        "volver a una casa en la que nunca vivimos\n" +
        "y encontrar la luz encendida en la cocina.",
      author_note:
        "Texto demo inicial. Se ocultará automáticamente cuando lleguen las primeras publicaciones de la comunidad.",
      dedication: "",
      reading_minutes: 2,
      featured: true,
      is_demo: true,
      isDemo: true,
      is_published: true,
      sort_order: 1
    },
    {
      id: "1cd85b11-9e92-4dfb-950d-06f6daf20628",
      slug: "demo-inventario-de-lluvias-menores",
      author_id: "58c71226-143b-47a6-9b4a-9dac1944f33d",
      author_name: "Clara Mendizábal",
      title: "Inventario de lluvias menores",
      form: "prosa-poetica",
      year: "2026",
      epigraph: "Cuaderno de agosto, página catorce.",
      body:
        "Hay lluvias que no buscan inundar nada; apenas bajan para cambiarle el olor al cemento y recordarles a las ventanas que todavía saben empañarse.\n\n" +
        "A las seis de la tarde la calle entera se vuelve un espejo paciente. Pasa un camión lento, pasa el panadero con su bicicleta cubierta de plástico azul, y por un minuto la ciudad parece escrita a lápiz sobre papel húmedo.\n\n" +
        "Cuando escampa, nadie dice gracias, pero todos caminamos un poco más despacio para no borrar las nubes del charco.",
      author_note: "Texto de muestra para el formato de prosa poética.",
      dedication: "",
      reading_minutes: 2,
      featured: true,
      is_demo: true,
      isDemo: true,
      is_published: true,
      sort_order: 2
    },
    {
      id: "87def84f-fa54-4e42-880c-5ff2daf2e820",
      slug: "demo-apuntes-sobre-leer-en-voz-baja",
      author_id: "610eb26e-4317-408c-9376-6aa29c5f75b4",
      author_name: "Inés Valverde",
      title: "Apuntes sobre leer en voz baja",
      form: "ensayo",
      year: "2026",
      epigraph: "",
      body:
        "Leer en voz baja es una forma discreta de hospitalidad. Cuando pronunciamos un verso apenas por encima del silencio, el ritmo deja de pertenecer solo a la página y prueba su peso en el aire de la habitación.\n\n" +
        "No hace falta un auditorio para saber si una línea respira: basta escuchar dónde se detiene la voz sin que una coma se lo pida. Un archivo literario debería parecerse a esa mesa tranquila, lejos del apuro de los muros interminables y cerca de la atención que merece cada palabra.",
      author_note: "Texto de muestra para el formato de ensayo breve.",
      dedication: "",
      reading_minutes: 3,
      featured: true,
      is_demo: true,
      isDemo: true,
      is_published: true,
      sort_order: 3
    },
    {
      id: "b7e64096-1476-42cc-be0e-5c77bf28863f",
      slug: "demo-la-llave-del-tercer-cajon",
      author_id: "e86b2fe5-933e-4431-8eeb-0bb27c2b000b",
      author_name: "Tomás Ibarra",
      title: "La llave del tercer cajón",
      form: "microcuento",
      year: "2026",
      epigraph: "",
      body:
        "Durante veinte años mi abuelo guardó una llave de latón en el tercer cajón del escritorio. Nunca nos dijo qué cerradura abría.\n\n" +
        "El día que vaciamos la casa probamos cada puerta, cada baúl y hasta el candado oxidado del patio. No giró en ninguna. Solo al caer la tarde entendí que no pertenecía a un mueble: la conservaba para no olvidar la forma exacta de la casa que había dejado atrás en su juventud.",
      author_note: "Texto de muestra para el formato de microcuento.",
      dedication: "",
      reading_minutes: 1,
      featured: true,
      is_demo: true,
      isDemo: true,
      is_published: true,
      sort_order: 4
    }
  ];

  global.ANEMOIA_FORMS = FORMS;
  global.ANEMOIA_FALLBACK = {
    authors: AUTHORS,
    pieces: PIECES
  };
})(window);
