#version 3.7;

// Objeto completo: bloco vazado, rebites e uma cupula recortada.
// ETAPA: 0 = completo; 1 = difference; 2 = union; 3 = intersection.
#ifndef (ETAPA)
  #declare ETAPA = 0;
#end

global_settings { assumed_gamma 1.0 }
background { color rgb <0.03, 0.05, 0.09> }
camera { location <5, 4, -8> look_at <0, 0.3, 0> angle 38 }
light_source { <-4, 7, -4> color rgb 1 }
plane {
  y, -1
  pigment { color rgb <0.16, 0.18, 0.22> }
}

#declare AZUL = texture {
  pigment { color rgb <0.06, 0.42, 0.65> }
  finish { diffuse 0.8 phong 0.35 }
}
#declare DOURADO = texture {
  pigment { color rgb <0.95, 0.55, 0.09> }
  finish { diffuse 0.8 phong 0.5 }
}

// DIFFERENCE: o cilindro atravessa o bloco no eixo Z.
// As pontas ultrapassam o bloco para evitar superficies coincidentes.
#declare BlocoVazado = difference {
  box { <-1, -1, -0.5>, <1, 0.9, 0.5> }
  cylinder { <0, -0.05, -0.7>, <0, -0.05, 0.7>, 0.52 }
  texture { AZUL }
}

// UNION: rebites parcialmente embutidos em uma placa frontal.
// A placa deixa a abertura central livre.
#declare Detalhes = union {
  box { <-0.94, 0.61, -0.56>, <0.94, 0.83, -0.46> }
  sphere { <-0.77, 0.72, -0.56>, 0.11 }
  sphere { < 0.77, 0.72, -0.56>, 0.11 }
  texture { DOURADO }
}

// INTERSECTION: apenas a parte da esfera dentro da caixa permanece.
// A caixa corta a metade inferior e limita a profundidade da cupula.
#declare Cupula = intersection {
  sphere { <0, 0.87, 0>, 0.66 }
  box { <-0.8, 0.87, -0.44>, <0.8, 1.6, 0.44> }
  texture { DOURADO }
}

// A geometria visivel e sempre uma operacao CSG.
// Nao ha box, sphere ou cylinder soltos no objeto final.
#switch (ETAPA)
  #case (0)
    union {
      object { BlocoVazado }
      object { Detalhes }
      object { Cupula }
    }
    #break
  #case (1)
    object { BlocoVazado }
    #break
  #case (2)
    object { Detalhes translate <0, -1.61, 0> }
    #break
  #case (3)
    object { Cupula translate <0, -1.87, 0> }
    #break
  #else
    #error "ETAPA deve ser 0, 1, 2 ou 3."
#end
