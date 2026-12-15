#version 3.7;

// Comparacao de pigment, finish e normal.
//                    ESQUERDA        DIREITA
// Linha superior:    fosco liso      brilhante liso
// Linha inferior:    fosco bumps     brilhante bumps
// Mesma geometria, cor e escala de relevo em cada comparacao.
global_settings { assumed_gamma 1.0 }

background { color rgb <0.04, 0.06, 0.1> }
camera {
  location <0, 2, -11>
  look_at <0, 1.6, 0>
  angle 38
  right x*image_width/image_height
}
light_source { <-4, 6, -4> color rgb 1 }
plane {
  y, -0.1
  pigment { color rgb <0.18, 0.2, 0.24> }
  finish { ambient 0.06 diffuse 0.8 }
}

// PIGMENT define a cor, mantida igual para isolar os outros efeitos.
#declare CorBase = pigment { color rgb <0.15, 0.6, 0.85> }

// FINISH controla a resposta a luz.
// Fosco: iluminacao difusa, sem destaque especular.
#declare Fosco = finish {
  ambient 0.06
  diffuse 0.8
  specular 0
  phong 0
}

// Brilhante: destaque especular concentrado sobre a mesma cor.
#declare Brilhante = finish {
  ambient 0.06
  diffuse 0.8
  specular 0.85
  roughness 0.015
  phong 0
}

// SUPERIOR ESQUERDA: fosco, superficie lisa.
sphere {
  <-1.05, 2.6, 0>, 0.75
  texture {
    pigment { CorBase }
    finish { Fosco }
  }
}

// SUPERIOR DIREITA: brilhante, superficie lisa.
sphere {
  <1.05, 2.6, 0>, 0.75
  texture {
    pigment { CorBase }
    finish { Brilhante }
  }
}

// NORMAL perturba a orientacao usada na iluminacao.
// bumps cria relevo aparente; nao modifica a silhueta da esfera.
// 0.35 controla a intensidade; scale 0.13 controla o tamanho do padrao.

// INFERIOR ESQUERDA: fosco, com relevo procedural.
sphere {
  <-1.05, 0.65, 0>, 0.75
  texture {
    pigment { CorBase }
    finish { Fosco }
    normal { bumps 0.35 scale 0.13 }
  }
}

// INFERIOR DIREITA: brilhante, com o mesmo relevo procedural.
sphere {
  <1.05, 0.65, 0>, 0.75
  texture {
    pigment { CorBase }
    finish { Brilhante }
    normal { bumps 0.35 scale 0.13 }
  }
}
