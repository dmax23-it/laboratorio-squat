# Dati 3D · 3D data

Le mesh delle ossa in `dati/ossa_sim/obj/` e incorporate in `index.html` vengono da **BodyParts3D 4.0**.
The bone meshes in `dati/ossa_sim/obj/` and embedded in `index.html` come from **BodyParts3D 4.0**.

> BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International

- Fonte · Source: https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html (`isa_BP3D_4.0_obj_99.zip`)
- Licenza · Licence: https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html — https://creativecommons.org/licenses/by/4.0/

Modifiche · Changes:
- selezionate solo le ossa (205) e le cartilagini costali · only bones (205) and costal cartilages kept;
- le ossa pari di sinistra sono sostituite dallo specchio delle destre (scheletro simmetrico) · left paired bones replaced by mirrored right bones;
- nella pagina i vertici sono quantizzati (passo ~0,03 mm) · vertices quantised in the page (~0.03 mm step);
- `centri.json` contiene centri articolari e tabelle di contatto calcolati da questo progetto · joint centres and contact tables computed by this project.

Chi riusa le mesh deve citare BodyParts3D come sopra · Anyone reusing the meshes must credit BodyParts3D as above.
