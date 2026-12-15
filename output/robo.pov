#version 3.7;


// CSG: union (uniao), intersection (intersecao), difference (diferenca).
global_settings { assumed_gamma 1.0 }

camera {
  location <0, 3, -9>
  look_at <0, 0.25, 0>
  angle 40
}

light_source {
  <-4, 7, -5>
  color rgb <1, 1, 1>
}

background { color rgb <0.035, 0.04, 0.045> }

plane {
  y, -1.2
  pigment { color rgb <0.18, 0.2, 0.24> }
  finish { ambient 0.08 diffuse 0.8 }
}

#declare PELE = texture {
  pigment { color rgb <0.015, 0.42, 0.49> }
  finish { ambient 0.08 diffuse 0.85 phong 0.65 phong_size 45 }
}

#declare OLHOS = texture {
  pigment { color rgb <1, 0.62, 0.04> }
  finish { ambient 0.1 diffuse 0.8 phong 0.6 }
}

// UNIAO: todas as partes formam um unico objeto composto.
union {
  // INTERSECAO: a caixa limita a esfera, suavizando os cantos do tronco.
  intersection {
    box { <-0.8, -0.65, -0.35>, <0.8, 0.65, 0.35> }
    sphere { <0, 0, 0>, 1.07 }
    texture { PELE }
  }

  // Pescoco.
  cylinder {
    <0, 0.55, 0>, <0, 0.85, 0>, 0.22
    texture { PELE }
  }

  // DIFERENCA: uma pequena caixa escava a boca na cabeca esferica.
  difference {
    sphere { <0, 0, 0>, 0.57 }
    box { <-0.19, -0.23, -0.65>, <0.19, -0.18, -0.47> }
    texture { PELE }
    translate <0, 1.23, 0>
  }

  // Olhos voltados para a camera 
  sphere { <-0.22, 1.3, -0.515>, 0.085 texture { OLHOS } }
  sphere { < 0.22, 1.3, -0.515>, 0.085 texture { OLHOS } }

  // Bracos: cilindros locais inclinados e deslocados 
  cylinder {
    <0, 0, 0>, <0, -0.78, 0>, 0.16
    rotate <0, 0, -40>
    translate <-0.88, 0.43, 0>
    texture { PELE }
  }
  cylinder {
    <0, 0, 0>, <0, -0.78, 0>, 0.16
    rotate <0, 0, 40>
    translate <0.88, 0.43, 0>
    texture { PELE }
  }

  // Pernas curtas
  cylinder {
    <-0.47, -0.58, 0>, <-0.47, -1.2, 0>, 0.17
    texture { PELE }
  }
  cylinder {
    <0.47, -0.58, 0>, <0.47, -1.2, 0>, 0.17
    texture { PELE }
  }
}
