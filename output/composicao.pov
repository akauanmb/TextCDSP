#version 3.7;

// COMPOSICAO: tres planos de profundidade com oclusao legivel.
// A camera esta no lado negativo de Z: menor Z = mais perto.
global_settings { assumed_gamma 1.0 }

background { color rgb <0.04, 0.07, 0.12> }
camera {
  location <0, 2.5, -10>
  look_at <0, 0.6, 0>
  angle 38
}
light_source { <-4, 7, -6> color rgb 1 }
plane {
  y, -0.6
  pigment { color rgb <0.18, 0.2, 0.24> }
  finish { ambient 0.08 diffuse 0.8 }
}

// PRIMEIRO PLANO: esfera laranja, Z = -2.
// Sobrepoe uma parte consideravel da lateral esquerda do bloco.
// Seu contorno entra no bloco, sem apenas tocar a aresta.
sphere {
  <-0.85, 0.2, -2>, 0.8
  texture {
    pigment { color rgb <0.95, 0.27, 0.055> }
    finish { ambient 0.1 diffuse 0.8 phong 0.4 phong_size 45 }
  }
}

// PLANO MEDIO: bloco azul, proximo de Z = 0.
// A parte superior fica visivel acima da esfera.
// A lateral direita cobre parte do cilindro distante.
box {
  <-0.6, -0.6, -0.25>, <1, 1.15, 0.65>
  texture {
    pigment { color rgb <0.035, 0.48, 0.62> }
    finish { ambient 0.1 diffuse 0.85 phong 0.2 }
  }
}

// FUNDO: cilindro violeta, Z = 2.4.
// O topo e a lateral direita permanecem visiveis alem do bloco.
// A altura diferente separa claramente os contornos superiores.
cylinder {
  <1.3, -0.6, 2.4>, <1.3, 2.3, 2.4>, 0.72
  texture {
    pigment { color rgb <0.49, 0.34, 0.67> }
    finish { ambient 0.1 diffuse 0.85 phong 0.25 }
  }
}
