#version 3.7;

// Da esquerda para a direita: opaco, vidro colorido, refletivo.
global_settings {
  assumed_gamma 1.0
  max_trace_level 12
}

background { color rgb <0.07, 0.1, 0.16> }
camera {
  location <0, 2.4, -12>
  look_at <0, 0.85, 0>
  angle 38
  right x*image_width/image_height
}

// Luz frontal: permite comparar os destaques nos tres materiais.
light_source { <-4, 7, -4> color rgb 1 }
// Luz traseira: atravessa o vidro, que usa sombras transparentes.
light_source { <0, 4, 3> color rgb <0.55, 0.6, 0.7> }

plane {
  y, -0.1
  pigment {
    checker color rgb <0.15, 0.17, 0.2>, color rgb <0.48, 0.5, 0.54>
    scale 0.8
  }
  finish { ambient 0.05 diffuse 0.85 }
}

// O painel quadriculado fica ATRAS das esferas.
// Seu padrao revela o bloqueio, a distorcao por refracao e os reflexos.
plane {
  z, 4
  pigment {
    checker color rgb <0.85, 0.65, 0.3>, color rgb <0.08, 0.18, 0.32>
    scale 0.65
  }
  finish { ambient 0.15 diffuse 0.8 }
}

// 1. OPACO: transmit = 0, sem reflexao.
// O fundo e completamente bloqueado pela esfera.
sphere {
  <-2.2, 0.75, 0>, 0.85
  texture {
    pigment { color rgbt <0.1, 0.6, 0.85, 0> }
    finish {
      ambient 0.05
      diffuse 0.85
      specular 0.15
      roughness 0.04
      reflection 0
    }
  }
}

// 2. TRANSPARENTE COLORIDO: T = 0.85 transmite a maior parte da luz.
// rgbt transmite luz sem filtra-la pela cor do pigmento;
// fade_color colore o percurso dentro do vidro por absorcao.
// ior = 1.5 desvia os raios e distorce o quadriculado ao fundo.
sphere {
  <0, 0.75, 0>, 0.85
  texture {
    pigment { color rgbt <0.1, 0.6, 0.85, 0.85> }
    finish {
      ambient 0
      diffuse 0.1
      specular 0.8
      roughness 0.01
      reflection { 0, 1 fresnel on }
      conserve_energy
    }
  }
  interior {
    ior 1.5
    fade_color <0.12, 0.65, 0.85>
    fade_distance 1.5
    fade_power 1001
  }
  // A transparencia permite sombras coloridas; causticas exigiriam photons.
}

// 3. REFLETIVO: superficie opaca com reflexao forte do ambiente.
// O quadriculado visto aqui e refletido; nao atravessa a esfera.
sphere {
  <2.2, 0.75, 0>, 0.85
  texture {
    pigment { color rgb <0.75, 0.78, 0.82> }
    finish {
      ambient 0
      diffuse 0.1
      specular 0.9
      roughness 0.008
      reflection 0.85
      conserve_energy
    }
  }
}
