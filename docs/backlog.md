# Candidatas para próximas herramientas

## 1. Relación de onda estacionaria y pérdida de retorno

- **Consulta objetivo** «calculadora ROE VSWR pérdida de retorno».
- **Fórmula** Para el módulo del coeficiente de reflexión `ρ = |Γ|`, `VSWR = (1 + ρ)/(1 − ρ)` y `RL = −20·log₁₀(ρ)` en dB. [Keysight, *Noise Figure Measurement Accuracy*, §3.4.3](https://www.keysight.com/us/en/assets/7018-06829/application-notes/5952-3706.pdf#page=25)
- **Dificultad** Baja. Las conversiones son directas y reversibles en una línea pasiva.
- **Riesgo técnico** La pérdida de retorno tiene signo opuesto a la lectura de `S₁₁` en dB. Los extremos de adaptación ideal y reflexión total requieren mostrar infinito en la salida correspondiente.

## 2. Ruido térmico y figura de ruido

- **Consulta objetivo** «calculadora ruido térmico kTB figura de ruido».
- **Fórmula** El ruido térmico disponible es `P = k·T·B`, con temperatura de fuente `T` en kelvin y ancho de banda equivalente de ruido `B` en Hz. La figura de ruido `NF` en dB da `F = 10^(NF/10)` y `Tₑ = (F − 1)·290 K`. El ruido equivalente total referido a la entrada es `k·B·(T + Tₑ)`. [Keysight, *Fundamentals of RF and Microwave Noise Figure Measurements*, ecs. 1-3 a 1-5](https://www.keysight.com/us/en/assets/7018-06808/application-notes/5952-8255.pdf#page=8) · [NIST SP 330, valor de k](https://www.nist.gov/pml/special-publication-330/sp-330-section-2)
- **Dificultad** Media. Hay que distinguir densidad espectral, potencia integrada y contribución del receptor.
- **Riesgo técnico** Usar el ancho de banda de −3 dB como ancho equivalente de ruido puede sesgar la potencia. La temperatura de referencia de la figura de ruido es 290 K incluso si la fuente tiene otra temperatura.

## 3. Longitud de onda y antena de cuarto de onda

- **Consulta objetivo** «calculadora longitud antena cuarto de onda».
- **Fórmula** En espacio libre, `λ = c/f` y la longitud nominal del monopolo de cuarto de onda es `λ/4`. [Texas Instruments AN058, §§3.2–3.3](https://www.ti.com/lit/an/swra161b/swra161b.pdf#page=5) · [NIST CODATA, valor de c](https://physics.nist.gov/cuu/Constants/Value/c.html)
- **Dificultad** Baja. Una frecuencia positiva basta para el cálculo nominal.
- **Riesgo técnico** El plano de masa, la geometría y los materiales próximos afectan a la resonancia del montaje. La longitud nominal sirve de punto de partida para el ajuste.

## 4. Resonancia LC

- **Consulta objetivo** «calculadora frecuencia de resonancia LC».
- **Fórmula** `f₀ = 1/(2π√(LC))`, con `L` en henrios y `C` en faradios, para componentes ideales en serie o en paralelo. [MIT 6.071J, *Sinusoidal Steady State Response of Linear Circuits*, p. 9](https://ocw.mit.edu/courses/6-071j-introduction-to-electronics-signals-and-measurement-spring-2006/resources/resonance_qfactr/)
- **Dificultad** Baja. La fórmula se puede invertir para obtener `L` o `C`.
- **Riesgo técnico** Las tolerancias, la capacitancia parásita y la autorresonancia del inductor limitan la precisión del valor nominal.

## 5. Atenuadores resistivos en π y en T

- **Consulta objetivo** «calculadora atenuador resistivo pi T 50 ohm».
- **Fórmula** Para una atenuación `A` en dB, toma `a = 10^(A/20)` y la misma impedancia real `Z₀` a ambos lados. En T, cada resistencia serie es `Z₀(a − 1)/(a + 1)` y la derivación central es `2Z₀a/(a² − 1)`. En π, cada derivación es `Z₀(a + 1)/(a − 1)` y la resistencia serie central es `Z₀(a² − 1)/(2a)`. [Michael Steer, *Microwave and RF Design III*, §5.5.2](https://eng.libretexts.org/Bookshelves/Electrical_Engineering/Electronics/Microwave_and_RF_Design_III_-_Networks_%28Steer%29/05%3A_Chapter_5/5.5%3A_Terminations_and_Attenuators)
- **Dificultad** Media. Las dos topologías requieren identificar cada resistencia y verificar la adaptación.
- **Riesgo técnico** Redondear a valores comerciales cambia tanto la atenuación como la adaptación. La potencia disipada limita la señal admisible.

## 6. Tiempo de subida y ancho de banda

- **Consulta objetivo** «calculadora tiempo de subida ancho de banda osciloscopio».
- **Fórmula** Para un paso bajo de un solo polo, el tiempo de subida del 10 % al 90 % es `tᵣ = ln(9)/(2π·BW) ≈ 0,35/BW`, con `BW` en Hz al punto de −3 dB. [Tektronix, *Evaluating Oscilloscopes*, sección de tiempo de subida](https://www.tek.com/en/documents/primer/evaluating-oscilloscopes)
- **Dificultad** Baja. Se puede despejar cualquiera de las dos variables.
- **Riesgo técnico** La constante cambia con la respuesta del instrumento. Usar 0,35 para un osciloscopio con otra respuesta puede subestimar su tiempo de subida.

## 7. Conversión dBµV y dBm

- **Consulta objetivo** «convertir dBµV a dBm 50 ohm 75 ohm».
- **Fórmula** Para la tensión RMS medida sobre una carga resistiva `R`, `P = V_RMS²/R` y `dBm = dBµV − 90 − 10·log₁₀(R/1 Ω)`. [Keysight, *FormatUnit Property*](https://helpfiles.keysight.com/csg/NA520xA/Programming/COM_Reference/Properties/FormatUnit_Property.htm)
- **Dificultad** Baja. La conversión es directa al especificar la resistencia.
- **Riesgo técnico** Usar tensión de pico o tensión en circuito abierto en lugar de la tensión RMS sobre la carga produce un error de nivel. La fórmula supone una carga resistiva.

## 8. Reactancia e impedancia

- **Consulta objetivo** «calculadora reactancia inductiva capacitiva impedancia RLC».
- **Fórmula** Para `f > 0`, `X_L = 2πfL` y `X_C = −1/(2πfC)`. La impedancia del RLC en serie es `Z = R + j(X_L + X_C)`. [MIT 6.101, *Summary – Parallel Series RLC*](https://web.mit.edu/6.101/www/s2020/handouts/L01_4.pdf#page=16)
- **Dificultad** Media. Las salidas pueden expresarse en forma rectangular y polar.
- **Riesgo técnico** En continua, el condensador ideal se comporta como un circuito abierto. Cerca de la autorresonancia de un componente real, sus parásitos pueden dominar la impedancia.
