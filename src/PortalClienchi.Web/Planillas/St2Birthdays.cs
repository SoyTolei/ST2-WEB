namespace PortalClienchi.Web.Planillas;

/// <summary>
/// Cumpleaños del equipo (lista base, diciembre 2026). Si alguien tiene el cumpleaños cargado
/// en ADMIN, manda ese; esta lista cubre al resto, incluso a quien todavía no entró nunca.
/// Se usa para el festejo propio (saludo, torta y globos) y para avisarle al resto en el globo.
/// </summary>
public static class St2Birthdays
{
    public sealed record Entry(string MmDd, string Name, string Email);

    /// <summary>DD/MM, nombre para mostrar y correo.</summary>
    private static readonly (string Ddmm, string Name, string Email)[] Raw =
    [
        ("12/02", "Silvina Villegas", "silvina.villegas@thomsonreuters.com"),
        ("26/02", "Belén Foschiatti", "belen.foschiatti@thomsonreuters.com"),
        ("06/03", "Alejandra Caffaratti", "alejandra.caffaratti@thomsonreuters.com"),
        ("17/03", "Alicia Fernández", "alicia.fernandez@thomsonreuters.com"),
        ("25/03", "Sabrina Rodríguez", "sabrinacecilia.rodriguezcuaglia@thomsonreuters.com"),
        ("27/04", "Alexis Ruiz Marval", "alexis.ruiz@thomsonreuters.com"),
        ("03/05", "Rodrigo Giusti", "rodrigo.giusti@thomsonreuters.com"),
        ("17/05", "Braian Avilé", "braian.avile@thomsonreuters.com"),
        ("22/05", "Roselba Benítez de Ruiz", "roselba.delv.benitezderuiz@thomsonreuters.com"),
        ("30/05", "Ariel Alves", "ariel.alves@thomsonreuters.com"),
        ("20/06", "Paula Fuentealba", "paula.fuentealba@thomsonreuters.com"),
        ("02/07", "Matías Ferrari", "matias.ferrari@thomsonreuters.com"),
        ("04/07", "Georgina Piella", "vanesageorgina.piella@thomsonreuters.com"),
        ("16/07", "Facundo Ibáñez Ormazábal", "facundo.ibanez@thomsonreuters.com"),
        ("25/08", "Gisela Crosenzi", "gisela.crosenzi@thomsonreuters.com"),
        ("11/09", "Estefanía Paz", "estefania.paz@thomsonreuters.com"),
        ("21/09", "William Céspedes", "william.cespedeshuaman@thomsonreuters.com"),
        ("06/10", "Carolina Ibáñez", "carolina.ibanez@thomsonreuters.com"),
        ("09/10", "Marcelo Velásquez", "marcelo.velasquezmunoz@thomsonreuters.com"),
        ("23/10", "Juan Mora", "juan.mora@thomsonreuters.com"),
        ("25/10", "Martín Spagnulo", "martin.spagnulo@thomsonreuters.com"),
        ("29/10", "Charles Olveira", "charles.olveira@thomsonreuters.com"),
        ("01/11", "Agustín Román", "agustin.roman@thomsonreuters.com"),
        ("12/11", "Iván Torchio", "ivanezequiel.torchio@thomsonreuters.com"),
        ("14/11", "Jorge Teti", "jorgeeduardo.teti@thomsonreuters.com"),
        ("03/12", "Eleana Blanco", "eleana.blanco@thomsonreuters.com"),
        ("06/12", "Yohana Orellana", "yohanaelizabeth.orellana@thomsonreuters.com"),
        ("09/12", "Franco Zanna", "franco.zanna@thomsonreuters.com"),
        ("30/12", "Leonel Gallo", "leonel.gallo@thomsonreuters.com"),
    ];

    public static readonly IReadOnlyList<Entry> All = Raw
        .Select(r => new Entry(
            AppAccessRepository.NormalizeBirthday(r.Ddmm) ?? throw new InvalidOperationException($"Fecha inválida: {r.Ddmm}"),
            r.Name,
            r.Email.Trim().ToLowerInvariant()))
        .ToList();

    private static readonly Dictionary<string, Entry> ByEmail =
        All.ToDictionary(e => e.Email, StringComparer.OrdinalIgnoreCase);

    /// <summary>MM-DD de la lista para ese correo (null si no está).</summary>
    public static string? MmDdFor(string? email) =>
        email is not null && ByEmail.TryGetValue(email.Trim(), out var e) ? e.MmDd : null;

    public static string? NameFor(string? email) =>
        email is not null && ByEmail.TryGetValue(email.Trim(), out var e) ? e.Name : null;
}
