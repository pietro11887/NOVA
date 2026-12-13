// Bacini di nomi per nazionalità: i giocatori del database mock sono fittizi.

export interface NamePool {
  code: string;
  country: string;
  flag: string;
  first: string[];
  last: string[];
}

const p = (code: string, country: string, flag: string, first: string, last: string): NamePool => ({
  code,
  country,
  flag,
  first: first.split(' '),
  last: last.split(' '),
});

export const NATIONS: Record<string, NamePool> = Object.fromEntries(
  [
    p('IT', 'Italia', '🇮🇹', 'Luca Marco Matteo Andrea Lorenzo Davide Federico Alessio Simone Riccardo Tommaso Gabriele Nicolò Edoardo Filippo Samuele Giacomo Pietro Michele Daniele',
      'Ferrante Morandi Bellucci Cattaneo Galli Lombardo Rinaldi Fabbri Moretti Fontana Santoro Mariani Rizzo Caruso Testa Ferraro Bruno Leone Serra Villa Pagnotta Valentini Benedetti Orlando Sartori Guerra Righetti Zanella Brambati Ottolini'),
    p('EN', 'Inghilterra', '🏴', 'Jack Harry Oliver George Charlie Jacob Alfie Freddie Archie Leo Mason Callum Reece Kieran Tyler Jordan Ethan Lewis Ryan Owen',
      'Whitmore Ashford Hargreaves Pemberton Caldwell Thornton Bradshaw Fairbanks Holloway Kingsley Lockwood Marsden Prescott Radcliffe Sutton Wakefield Barlow Chadwick Dunmore Elswick Fenwick Gresham Hartley Ingram Langford'),
    p('ES', 'Spagna', '🇪🇸', 'Pablo Álvaro Hugo Diego Javier Sergio Adrián Iker Mario Raúl Daniel Carlos Marcos Rubén Gonzalo Íñigo Unai Aitor Fermín Jorge',
      'Ortega Navarro Molina Delgado Castillo Romero Iglesias Garrido Cabrera Vidal Moreno Santana Medina Prieto Rubio Serrano Morales Vega Peña Campos Fuentes Lozano Ibarra Arrieta Olmedo'),
    p('DE', 'Germania', '🇩🇪', 'Lukas Jonas Leon Finn Felix Niklas Maximilian Paul Tim Jan Moritz Florian Julian Lennart Kai Tobias Marvin Jannik Nico Fabian',
      'Krämer Hoffmann Becker Schulze Wagner Lindner Vogel Neumann Zimmermann Hartmann Krüger Lange Seidel Engel Kühn Pohl Franke Albrecht Sauer Richter Winkler Böhm Fuchs Busch Rathgeber'),
    p('FR', 'Francia', '🇫🇷', 'Lucas Hugo Théo Louis Mathis Enzo Nathan Antoine Maxime Bastien Clément Rayan Yanis Florian Adrien Jules Malo Wesley Quentin Romain',
      'Lefèvre Moreau Garnier Rousseau Fontaine Girard Bonnet Lambert Faure Mercier Blanchard Guérin Perrin Marchand Dupuis Leclerc Roussel Masson Barbier Renaud Gauthier Picard Fabre Lemoine Vasseur'),
    p('NL', 'Paesi Bassi', '🇳🇱', 'Daan Sem Lars Thijs Jesse Milan Bram Ruben Stijn Joey Teun Luuk Sven Mats Wout Jorrit Quinten Niels Gijs Rik',
      'de Vries van Dijkhuis Bakker Visser Smit Meijer de Boer Mulder de Groot Bos Vos Peters Hendriks van Leeuwen Dekker Brouwer de Wit Dijkman Kok Jacobs van der Laan Verhoeven Koster Prins Hoekstra'),
    p('PT', 'Portogallo', '🇵🇹', 'João Tiago Rafael Diogo Gonçalo Rúben Nuno Bruno André Francisco Pedro Duarte Henrique Rodrigo Martim Afonso Bernardo Simão Fábio Miguel',
      'Carvalho Sousa Pereira Ferreira Ribeiro Pinto Teixeira Correia Nunes Lopes Marques Cardoso Antunes Fonseca Barros Monteiro Coelho Quaresmo Valente Seixas Azevedo Magalhães Rebelo Pacheco Brito'),
    p('BR', 'Brasile', '🇧🇷', 'Gabriel Lucas Matheus Felipe Éder Igor Caio Murilo Wesley Kaio Yuri Pedro Bruno Renan Luan Vitor Diego Guilherme Juninho Alisson',
      'Silva Santos Oliveira Souza Costa Rocha Araújo Ribeiro Cavalcanti Nascimento Batista Freitas Teixeira Dias Monteiro Cardoso Andrade Farias Campos Rezende Pires Bezerra Lacerda Siqueira Tavora'),
    p('AR', 'Argentina', '🇦🇷', 'Lautaro Julián Enzo Alexis Rodrigo Nicolás Facundo Thiago Valentín Franco Gonzalo Leandro Exequiel Nahuel Marcos Lisandro Santiago Matías Alejo Agustín',
      'Herrera Aguilar Ponce Vera Cabral Quiroga Ledesma Funes Peralta Castro Villalba Sosa Benítez Domínguez Ruiz Rossi Olmos Bustos Coronel Maldonado Ojeda Arce Godoy Luna Pizarro'),
    p('BE', 'Belgio', '🇧🇪', 'Arthur Jules Lucas Charles Amadou Youri Leandro Maxim Thibaut Dries Wout Arne Zeno Timothy Romeo Aster Matias Hans Koni Mandela',
      'Peeters Janssens Maes Claes Goossens Wouters De Smet Lambrechts Dubois Willems Vermeulen Hermans Jacobs Michiels Lemmens De Cock Desmet Verbruggen Coppens Van Damme Devos Smets Wauters'),
    p('HR', 'Croazia', '🇭🇷', 'Luka Ivan Josip Mateo Marko Ante Mario Borna Duje Lovro Martin Petar Nikola Dominik Toni Kristijan Igor Bruno Marin Domagoj',
      'Horvat Babić Marić Jurić Novak Knežević Vuković Perić Matić Pavić Šimić Lovrić Grgić Kolar Tomić Bošnjak Vidović Radić Bilić Rukavina Zorić Galić Barić'),
    p('DK', 'Danimarca', '🇩🇰', 'Rasmus Mikkel Christian Andreas Jonas Victor Frederik Mads Oliver Gustav Morten Kasper Emil Magnus Jesper Thomas Albert Anders Jens Søren',
      'Nielsen Jensen Hansen Pedersen Andersen Sørensen Rasmussen Jørgensen Madsen Kristensen Olsen Thomsen Poulsen Lauridsen Skov Bech Vestergaard Holm Frandsen Kjær Juhl'),
    p('PL', 'Polonia', '🇵🇱', 'Jakub Kacper Piotr Mateusz Krzysztof Bartosz Kamil Przemysław Sebastian Adam Michał Paweł Karol Szymon Dawid Tymoteusz Jan Filip Wojciech Marcin',
      'Kowalski Nowak Wiśniewski Wójcik Lewandowicz Woźniak Dąbrowski Kozłowski Jankowski Mazur Kwiatkowski Krawczyk Piotrowski Grabowski Pawlak Michalski Zając Sikora Baran Rutkowski'),
    p('RS', 'Serbia', '🇷🇸', 'Dušan Aleksandar Sergej Nemanja Filip Strahinja Lazar Veljko Andrija Miloš Uroš Saša Vanja Luka Marko Nikola Ognjen Stefan Srđan Mihailo',
      'Jovanović Petrović Nikolić Marković Đorđević Stojanović Ilić Milošević Stanković Todorović Simić Kostadinović Obradović Radovanović Janković Vasić Lazić Tošić Ristović Spasić'),
    p('TR', 'Turchia', '🇹🇷', 'Arda Kerem Hakan Ferdi Orkun Mert Kenan Abdülkerim Salih Yunus Emre Çağlar Semih İsmail Okay Kaan Uğurcan Oğuz Berkay Eren',
      'Kaya Demir Şahin Öztürk Özdemir Arslan Doğan Kılıç Aslan Çetin Kara Koç Kurt Özkan Şimşek Aksoy Erdem Tekin Güneş Polat Bulut Avcı'),
    p('NO', 'Norvegia', '🇳🇴', 'Martin Alexander Sander Jørgen Kristoffer Ola Fredrik Oscar Marcus Andreas Leo Julian Torbjørn Aron Felix Morten Emil Håkon Sindre Eirik',
      'Haugen Lund Halvorsen Solberg Bakke Moen Dahl Lie Johansen Nygård Eide Hagen Rønning Tveit Vik Brekke Aune Fossum Sæther Myklebust'),
    p('SC', 'Scozia', '🏴', 'Andrew Scott Callum Kieran John Billy Ryan Lewis Lyndon Grant Nathan Jack Stuart Craig Angus Fraser Hamish Euan Rory Alasdair',
      'McAllister MacLeod Fraser Campbell Murray MacDonald Drummond Sinclair Buchanan McIntyre Galbraith Lennox Munro Baird Kerr Paterson Wallace Crawford Lindsay Moffat'),
    p('CH', 'Svizzera', '🇨🇭', 'Manuel Remo Denis Ruben Breel Nico Silvan Fabian Dan Michel Ardon Gregor Yvon Leonidas Cedric Noah Simon Djibril Luca Joël',
      'Müller Meier Schmid Keller Weber Huber Steiner Baumann Frei Gerber Moser Zürcher Brunner Bachmann Graf Kunz Marti Suter Wyss Bühler'),
    p('US', 'Stati Uniti', '🇺🇸', 'Christian Weston Tyler Brenden Gio Antonee Folarin Sergiño Ricardo Josh Malik Tim Haji Matt Cameron Jordan Gianluca Johnny Caleb Diego',
      'Pulman Adamson McKinley Reynard Dawson Mitchell Hayes Brooks Walker Morgan Sullivan Foster Bennett Ramsey Coleman Pierce Hudson Ellison Garrison Lawson Whitfield'),
    p('SN', 'Senegal', '🇸🇳', 'Sadio Ismaïla Idrissa Kalidou Pape Nicolas Iliman Abdou Moussa Boulaye Krépin Lamine Habib Cheikh Bamba Ibrahima Mamadou Formose Youssouf Nampalys',
      'Sow Fall Faye Cissé Diouf Seck Ndoye Mbaye Thiam Diagne Badji Sané Gomis Tine Dramé Ba Sy Kane Dieye Wade'),
    p('NG', 'Nigeria', '🇳🇬', 'Victor Ademola Samuel Alex Wilfred Kelechi Calvin Moses Joe Frank Raphael Taiwo Ola Semi Bright Chidera Terem Fisayo Cyriel Kenneth',
      'Okafor Adeyemi Eze Nwosu Obi Okonkwo Balogun Adebayo Chukwu Uche Afolabi Ibekwe Onyekachi Olawale Ogundipe Nnamdi Akinola Bello Ikenna Okeke'),
    p('MA', 'Marocco', '🇲🇦', 'Achraf Hakim Youssef Sofyan Azzedine Noussair Bilal Brahim Abde Ilias Amine Nayef Ismael Yassine Eliesse Chadi Oussama Romain Anass Soufiane',
      'Benali Tazi Alaoui Bennani Chraibi Idrissi El Fassi Berrada Lahlou Ouazzani Kettani Sebti Amrani Bouzid Naciri Tahiri Filali Rami Zerouali Hajji'),
    p('JP', 'Giappone', '🇯🇵', 'Kaoru Wataru Takumi Daichi Ritsu Junya Ko Hiroki Ayase Kyogo Daizen Yukinari Takehiro Kota Shogo Keito Yuito Reo Sota Haruki',
      'Tanaka Watanabe Yamamoto Kobayashi Sato Takahashi Yoshida Matsumoto Inoue Kimura Hayashi Shimizu Yamada Mori Ikeda Hashimoto Ishikawa Ogawa Fujita Okada'),
    p('KR', 'Corea del Sud', '🇰🇷', 'Dong-hyun Sung-min Ji-hoon Tae-yang Jun-young Min-seok Hyun-woo Seung-woo Do-yoon Jae-won Ye-jun Si-woo Ha-joon Joon-seo Woo-jin Seo-jun',
      'Kim Lee Park Choi Jung Kang Yoon Jang Lim Han Oh Shin Kwon Song'),
    p('CO', 'Colombia', '🇨🇴', 'Luis James Jhon Richard Davinson Yerry Daniel Jefferson Juan Camilo Rafael Kevin Jorge Carlos Johan Yáser Santiago Deiver Mateus Andrés',
      'Valencia Mosquera Palacio Restrepo Ospina Zapata Cardona Montoya Salazar Ocampo Giraldo Bedoya Henao Arango Mejía Rentería Londoño Velásquez Cárdenas Caicedo'),
    p('UY', 'Uruguay', '🇺🇾', 'Federico Darwin Ronald Manuel José Mathías Rodrigo Facundo Nicolás Maximiliano Giorgian Agustín Sebastián Brian Joaquín Santiago Guillermo Nahitan',
      'Pereira Silveira Techera Lemos Acosta Bentos Sequeira Olaza Fagúndez Larrañaga Etcheverry Pintos Arismendi Saravia Iturralde Mieres Abreu Lacalle Sosa Correa'),
  ].map((n) => [n.code, n]),
);

export const nationOf = (code: string): NamePool => NATIONS[code] ?? NATIONS.IT!;

export const COACH_NAMES = [
  'Ruggero Fenzi', 'Aldo Varriale', 'Owen Lacey', 'Jordi Abelló', 'Holger Renz', 'Patrice Bérard', 'Erik van Houten', 'Rui Fontes',
  'Tiago Leme', 'Mark Delaney', 'Sergio Calderón', 'Paolo Antinori', 'Gerard Mallory', 'Matthias Kerner', 'Yves Charpentier', 'Bas Sluiter',
  'Hélio Prado', 'Dario Concetti', 'Nick Hawley', 'Unai Etxeberria', 'Dirk Hollmann', 'Benoît Lacaze', 'Ronald Verbeek', 'Carlos Aragão',
  'Luciano Brandi', 'Simon Ward', 'Íker Lasarte', 'Uwe Baumgart', 'Gilles Renaudin', 'Pim Koolhaas', 'Vasco Marçal', 'Emanuele Riva',
];

export const REFEREE_NATIONS = ['IT', 'EN', 'ES', 'DE', 'FR', 'NL', 'PT', 'BR', 'US', 'SC', 'TR', 'PL', 'DK', 'CH', 'RS', 'NO', 'HR', 'BE'];
